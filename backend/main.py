import os

import kagglehub
import numpy as np
import pandas as pd
from fastapi import FastAPI
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LinearRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.model_selection import train_test_split

DATASET = "anthonypino/melbourne-housing-market"
FILE = "Melbourne_housing_FULL.csv"
CATEGORICAL_FEATURES = ["Regionname", "Type"]
NUMERIC_FEATURES = ["Rooms", "Distance", "Bathroom", "Car", "Landsize"]
TARGET = "Price"

app = FastAPI()
_df: pd.DataFrame | None = None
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
        df = df[CATEGORICAL_FEATURES + NUMERIC_FEATURES + [TARGET]].dropna().copy()
        df[TARGET] = np.log(df[TARGET])
        _df = df
    return _df



@app.get("/data")
def data(limit: int = 20):
    df = get_df()
    sample = df.head(limit)
    sample = sample.astype(object).where(sample.notna(), None)
    return {"rows": len(df), "columns": list(df.columns), "data": sample.to_dict(orient="records")}

def train():
    df = get_df()
    X = df.drop(columns='Price')
    y = df['Price']
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    model.fit(X_train, y_train)

