import os

import kagglehub
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LinearRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from fastapi.middleware.cors import CORSMiddleware

from pydantic import BaseModel

DATASET = "anthonypino/melbourne-housing-market"
FILE = "Melbourne_housing_FULL.csv"
CATEGORICAL_FEATURES = ["Regionname", "Type"]
NUMERIC_FEATURES = ["Rooms", "Distance", "Bathroom", "Car", "Longtitude", "Lattitude"]
TARGET = "Price"

# Apply a is_missing flag to entries that are missing these instead of dropping them
# Based on number of missing values, these have 10k+ missing values each
IMPUTE_FEATURES = ["Landsize", "BuildingArea", "YearBuilt"]
MEDIANS: dict[str, float] = {}

FEATURES = (CATEGORICAL_FEATURES + NUMERIC_FEATURES + IMPUTE_FEATURES + [f"{c}_missing" for c in IMPUTE_FEATURES])
USER_INPUT_FEATURES = ["Rooms", "Bathroom", "Car", "Landsize", "BuildingArea", "YearBuilt"]

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # your Vite dev server
    allow_methods=["*"],
    allow_headers=["*"],
)

_df: pd.DataFrame | None = None
_suburbs: pd.DataFrame | None = None
model = Pipeline([
    ("prep", ColumnTransformer(
        [("cat", OneHotEncoder(drop="first", handle_unknown="ignore"), CATEGORICAL_FEATURES)],
        remainder="passthrough",
    )),
    ("reg", LinearRegression()),
])


def get_df() -> pd.DataFrame:
    """Download once, keep the columns we need, drop incomplete rows, log the price."""
    global _df
    if _df is None:
        folder = kagglehub.dataset_download(DATASET)
        df = pd.read_csv(os.path.join(folder, FILE))

        df = df.dropna(subset=[TARGET] + CATEGORICAL_FEATURES + NUMERIC_FEATURES).copy()

        df[TARGET] = np.log(df[TARGET])
        _df = df
    return _df

def get_suburbs() -> pd.DataFrame:
    """Suburb -> Regionname, Distance and centre coordinates, built from the raw data."""
    global _suburbs
    if _suburbs is None:
        folder = kagglehub.dataset_download(DATASET)
        raw = pd.read_csv(os.path.join(folder, FILE))
        raw = raw.dropna(subset=["Suburb", "Regionname", "Distance", "Lattitude", "Longtitude"])
        _suburbs = raw.groupby("Suburb").agg(
            Regionname=("Regionname", lambda s: s.mode()[0]),
            Distance=("Distance", "median"),
            Lattitude=("Lattitude", "median"),
            Longtitude=("Longtitude", "median"),
        )
    return _suburbs

def fill_na(x: pd.DataFrame, fit: bool = False):
    x = x.copy()
    for col in IMPUTE_FEATURES:
        if fit:
             MEDIANS[col] = x[col].median()
        x[f"{col}_missing"] = x[col].isna().astype(int) 
        x[col] = x[col].fillna(MEDIANS[col])
    return x

def train_model():
    df = get_df()
    X = df.drop(columns='Price')
    y = df['Price']
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3, random_state=42)

    X_train = fill_na(X_train, fit=True)    # Store each columns medians using the training split
    X_test = fill_na(X_test)                # Fill empty with medians from training split 
    print(X_train[FEATURES].dtypes)
    model.fit(X_train[FEATURES], y_train)

    pred_log = model.predict(X_test[FEATURES])
    pred = np.exp(pred_log)
    actual = np.exp(y_test)

    baseline = np.full(len(y_test), np.median(np.exp(y_train)))

    return {
        "r2_log": round(r2_score(y_test, pred_log), 3),
        "mae_dollars": round(mean_absolute_error(actual, pred)),
        "median_baseline: ": mean_absolute_error(np.exp(y_test), baseline),
    }

def convert_suburb(suburb: str, lat: float | None = None, long: float | None = None):
    lookup = get_suburbs()
    if suburb not in lookup.index:
        raise HTTPException(status_code=404, detail=f"Unknown suburb: {suburb}")

    row = lookup.loc[suburb]
    return {
        "suburb": suburb,
        "Regionname": row["Regionname"],
        "Distance": float(row["Distance"]),
        "Lattitude": lat if lat is not None else float(row["Lattitude"]),
        "Longtitude": long if long is not None else float(row["Longtitude"]),
    }

@app.get("/api/data")
def api_data(limit: int = 20):
    df = get_df()
    sample = df.head(limit)
    sample = sample.astype(object).where(sample.notna(), None)
    return {"rows": len(df), "columns": list(df.columns), "data": sample.to_dict(orient="records")}

@app.get("/api/data/bounds")
def api_data_bounds():
    df = get_df()
    bounds = {}
    for col in USER_INPUT_FEATURES:
        values = df[col].dropna()
        bounds[col] = {
            "min": float(values.min()),
            "max": float(values.max()),
            "low": float(values.quantile(0.01)),    # 99% of sales are above this
            "high": float(values.quantile(0.99)),   # 99% of sales are below this
        }
    return bounds


@app.get("/api/suburbs")
def api_suburbs():
    lookup = get_suburbs().reset_index()    
    grouped = lookup.groupby("Regionname")["Suburb"].apply(sorted)
    return grouped.to_dict()

@app.get("/api/model/train")
def api_train():
    return train_model()

@app.get("/api/convert-suburb")
def api_convert_suburb(suburb: str, lat: float | None = None, long: float | None = None):
    return convert_suburb(suburb, lat, long)

class PredictionFeatures(BaseModel):
    suburb: str
    type: str                          # "h", "u" or "t"
    rooms: int
    bathroom: int
    car: int
    lattitude: float | None = None
    longtitude: float | None = None
    landSize: float | None = None      # optional: these get imputed
    buildingArea: float | None = None
    yearBuilt: int | None = None


@app.post("/api/model/predict")
def predict(f: PredictionFeatures):
    loc = convert_suburb(f.suburb, f.lattitude, f.longtitude)   # 404s on unknown suburb

    # One row, using the dataset's column names so it matches training
    X = pd.DataFrame([{
        "Regionname": loc["Regionname"],
        "Type": f.type,
        "Rooms": f.rooms,
        "Distance": loc["Distance"],
        "Bathroom": f.bathroom,
        "Car": f.car,
        "Lattitude": loc["Lattitude"],
        "Longtitude": loc["Longtitude"],
        "Landsize": f.landSize,
        "BuildingArea": f.buildingArea,
        "YearBuilt": f.yearBuilt,
    }])
    X = fill_na(X)   # adds the _missing flags and fills blanks with the training medians

    price = float(np.exp(model.predict(X[FEATURES])[0]))
    return price