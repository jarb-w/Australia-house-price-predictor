import { useEffect, useState } from 'react'
import './App.css'

type PropertyType = "t" | "u" | "h" | "None";
type DatasetBounds = Record<string, { min: number; max: number; low: number; high: number }>;
type ModelError = { r2_log: number, mae_dollars: number, median_baseline: number };


interface FeatureInputProps {
  suburbsMap: Map<string, string[]>;
  datasetBounds: DatasetBounds;
  region: string;
  suburb: string;
  type: PropertyType;
  rooms: number;
  bathrooms: number;
  cars: number;
  landsize: number | null;
  buildingArea: number | null;
  yearBuilt: number | null;
  onSelectRegion: (region: string) => void;
  onSelectSuburb: (suburb: string) => void;
  onSelectType: (type: PropertyType) => void;
  onSelectRooms: (rooms: number) => void;
  onSelectBathrooms: (bathrooms: number) => void;
  onSelectCars: (cars: number) => void;
  onSelectLandsize: (landsize: number | null) => void;
  onSelectBuildingArea: (area: number | null) => void;
  onSelectYearBuilt: (year: number | null) => void;
}

const API = "http://localhost:8000/api";
const MODEL = "http://localhost:8000/api/model";

function boundsWarning(value: number | null, bounds?: { low: number, high: number }): string | null {
  if (value == null || !bounds) return null;
  if (value < bounds.low || value > bounds.high) {
    return `Unusual value: most properties are between ${bounds.low} and ${bounds.high}.`;
  }
  return null;
}

function FEATURE_INPUT({
  suburbsMap,
  datasetBounds,
  region, onSelectRegion,
  suburb, onSelectSuburb,
  type, onSelectType,
  rooms, onSelectRooms,
  bathrooms, onSelectBathrooms,
  cars, onSelectCars,
  landsize, onSelectLandsize,
  buildingArea, onSelectBuildingArea,
  yearBuilt, onSelectYearBuilt
} : FeatureInputProps) {
  const regionSuburbs = suburbsMap.get(region) ?? [];

  // Keys match the column names returned by /api/data/bounds
  const warnings = {
    rooms: boundsWarning(rooms, datasetBounds.Rooms),
    bathrooms: boundsWarning(bathrooms, datasetBounds.Bathroom),
    cars: boundsWarning(cars, datasetBounds.Car),
    landsize: boundsWarning(landsize, datasetBounds.Landsize),
    buildingArea: boundsWarning(buildingArea, datasetBounds.BuildingArea),
    yearBuilt: boundsWarning(yearBuilt, datasetBounds.YearBuilt),
  };
  const totalWarnings = Object.values(warnings).filter(Boolean).length;

  return (
    <div>
      <div>
        {/* Region selector */}
        <select
          value={region}
          onChange={(e) => {
            onSelectSuburb("");
            onSelectRegion(e.target.value);
          }}
        >
          <option value="">Select a region</option>
          {Array.from(suburbsMap.keys()).map((region) => (
            <option key={region} value={region}>{region}</option>
          ))}
        </select>

        {/* Suburb selector */}
        <select
          value={suburb}
          onChange={(e) => {
            onSelectSuburb(e.target.value);
          }}
        >
          <option value="">Select a suburb</option>
          {regionSuburbs.map((suburb) => (
            <option key={suburb} value={suburb}>{suburb}</option>
          ))}
        </select>

        {/* Type selector */}
        <select
          value={type}
          onChange={(e) => onSelectType(e.target.value as PropertyType)}
        >
          <option value="None">Select a type</option>
          <option value="t">Townhouse</option>
          <option value="u">Unit</option>
          <option value="h">House</option>
        </select>

        {/* Rooms selector */}
        <div>
          <input
            type="number"
            value={rooms}
            min={1}
            step={1}
            onChange={(e) => onSelectRooms(Number(e.target.value))}
          />
          {warnings.rooms && <p className='warning-message'>{warnings.rooms}</p>}
        </div>

        {/* Bathrooms selector */}
        <div>
          <input
            type="number"
            value={bathrooms}
            min={1}
            step={1}
            onChange={(e) => onSelectBathrooms(Number(e.target.value))}
          />
          {warnings.bathrooms && <p className='warning-message'>{warnings.bathrooms}</p>}
        </div>

        {/* Cars selector */}
        <div>
          <input
            type="number"
            value={cars}
            min={0}
            step={1}
            onChange={(e) => onSelectCars(Number(e.target.value))}
          />
          {warnings.cars && <p className='warning-message'>{warnings.cars}</p>}
        </div>

        {/* Landsize selector */}
        <div>
          <input
            type="number"
            value={landsize ?? ""}
            min={1}
            onChange={(e) => onSelectLandsize(Number(e.target.value))}
          />
          {warnings.landsize && <p className='warning-message'>{warnings.landsize}</p>}
        </div>

        {/* Building area selector */}
        <div>
          <input
            type="number"
            value={buildingArea ?? ""}
            min={1}
            onChange={(e) => onSelectBuildingArea(Number(e.target.value))}
          />
          {warnings.buildingArea && <p className='warning-message'>{warnings.buildingArea}</p>}
        </div>

        {/* Year built selector */}
        <div>
          <input
            type="number"
            value={yearBuilt ?? ""}
            minLength={4} maxLength={4}
            onChange={(e) => onSelectYearBuilt(Number(e.target.value))}
          />
          {warnings.yearBuilt && <p className='warning-message'>{warnings.yearBuilt}</p>}
        </div>

        {/* General warning message */}
        {totalWarnings > 0 && (
          <p className='warning-message'>
            There {totalWarnings === 1 ? "is 1 unusual value" : `are ${totalWarnings} unusual values`}. You can proceed with the prediction, but it may be less reliable.
          </p>
        )}
      </div>
        <button onClick={() => console.log(region)}>Show region</button>
    </div>
  );
}

function App() {
  const [suburbsMap, setSuburbsMap] = useState<Map<string, string[]>>();
  const [datasetBounds, setDatasetBounds] = useState<DatasetBounds>({});

  const [region, setRegion] = useState("");
  const [suburb, setSuburb] = useState("");
  const [type, setType] = useState<PropertyType>("None");
  const [rooms, setRooms] = useState(1);
  const [bathrooms, setBathrooms] = useState(1);
  const [cars, setCars] = useState(0);
  const [landsize, setLandsize] = useState(null);
  const [buildingArea, setBuildingArea] = useState(null);
  const [yearBuilt, setYearBuilt] = useState(null);

  const [trained, setTrained] = useState(false);
  const [modelError, setModelError] = useState({});
  const [predictedPrice, setPredictedPrice] = useState<number | null>(null);

  useEffect(() => {
    const fetchSuburbs = async() => {
      try {
        const res = await fetch(`${API}/suburbs`);

        if (res.ok) {
          const data: Record<string, string[]> = await res.json();
          setSuburbsMap(new Map(Object.entries(data)));
        }
      } catch (err) {
        console.log(err);
      }
    }

    const fetchDatasetBounds = async() => {
      try {
        const res = await fetch(`${API}/data/bounds`);
        if (res.ok) {
          const data: DatasetBounds = await res.json();
          setDatasetBounds(data);
        }
      } catch (err) {
        console.log(err);
      }
    }

    fetchSuburbs();
    fetchDatasetBounds();
  }, []);

  useEffect(() => {
    const trainModel = async() => {
      try {
        const res = await fetch(`${MODEL}/train`);
        if (res.ok) {
          const data: ModelError = await res.json();
          setModelError(data);
          setTrained(true);
        }
      } catch (err) {
        console.log(err);
      }
    }

    trainModel();
  }, []);

  const checkFeatures = () => {
    return (
      suburb != "" &&
      type != "None" &&
      rooms > 0 &&
      bathrooms > 0 &&
      cars >= 0
    );
  }

  const predict = async() => {
    if (!trained) return console.log("Model not trained");

    try {
      if (!checkFeatures()) return console.log("Not all features are filled");
      const data = {
        "suburb": suburb,
        "type": type,
        "rooms": rooms,
        "bathroom": bathrooms,
        "car": cars,
        "landsize": landsize,
        "buildingArea": buildingArea,
        "yearBuilt": yearBuilt
      };

      const res = await fetch(`${MODEL}/predict`, 
        { method: "POST", 
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data)
        });

      if (res.ok) {
        const data: number = await res.json();
        setPredictedPrice(data);
      }
    } catch (err) {
      console.log(err);
    }
  }


  return (
    <div>
      {suburbsMap &&
        <FEATURE_INPUT
          suburbsMap={suburbsMap}
          datasetBounds={datasetBounds}
          region={region} onSelectRegion={setRegion}
          suburb={suburb} onSelectSuburb={setSuburb}
          type={type} onSelectType={setType}
          rooms={rooms} onSelectRooms={setRooms}
          bathrooms={bathrooms} onSelectBathrooms={setBathrooms}
          cars={cars} onSelectCars={setCars}
          landsize={landsize} onSelectLandsize={setLandsize}
          buildingArea={buildingArea} onSelectBuildingArea={setBuildingArea}
          yearBuilt={yearBuilt} onSelectYearBuilt={setYearBuilt}
        />
      }

      <button
        onClick={() => predict()}
      >Predict</button>
      {predictedPrice != null && (
        <p>{predictedPrice}</p>
      )}
    </div>
  )
}

export default App