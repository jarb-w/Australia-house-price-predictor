import { useEffect, useState } from 'react'
import heroImg from './assets/hero.png'
import reactLogo from './assets/react.svg'
import viteLogo from './assets/vite.svg'
import './App.css'

interface FeatureInputProps {
  suburbs: Map<string, string[]>;
  onSelectSuburb: (suburb: string) => void;
  onSelectType: (type: "t" | "u" | "h") => void;
  onSelectRooms: (rooms: number) => void;
  onSelectBathroom: (bathrooms: number) => void;
  onSelectCar: (cars: number) => void;
  onSelectLandsize: (landsize: number) => void;
  onSelectBuildingArea: (area: number) => void;
  onSelectYearBuilt: (year: number) => void;
}

const API = "http://localhost:8000/api";
const MODEL = "http://localhost:8000/api/model";

function FEATURE_INPUT({
  suburbs,
  onSelectSuburb,
  onSelectType,
  onSelectRooms,
  onSelectBathroom,
  onSelectCar,
  onSelectLandsize,
  onSelectBuildingArea,
  onSelectYearBuilt
} : FeatureInputProps) {
  const [selectedRegion, setSelectedRegion] = useState("");
  const [selectedSuburb, setSelectedSuburb] = useState("")
  const regionSuburbs = suburbs.get(selectedRegion) ?? [];

  return (
    <div>
      <div>
        {/* Region selector */}
        <select
          value={selectedRegion}
          onChange={(e) => {
            setSelectedRegion(e.target.value);
            setSelectedSuburb("");
            onSelectSuburb("");
          }}  
        > 
          <option value="">Select a region</option>
          {Array.from(suburbs.keys()).map((region) => (
            <option key={region} value={region}>{region}</option>
          ))}
        </select>

        {/* Suburb selector */}
        <select
          value={selectedSuburb}
          onChange={(e) => {
            setSelectedSuburb(e.target.value);
            onSelectSuburb(e.target.value);
          }}  
        >
          <option value="">Select a suburb</option>
          {regionSuburbs.map((suburb) => (
            <option key={suburb} value={suburb}>{suburb}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

function App() {
  const [suburbs, setSuburbs] = useState<Map<string, string[]>>();

  useEffect(() => {
    const fetchSuburbs = async() => {
      try {
        const res = await fetch(`${API}/suburbs`);

        if (res.ok) {
          const data: Record<string, string[]> = await res.json();
          setSuburbs(new Map(Object.entries(data)));
          console.log("suburbs: ", data);
        }
      } catch (err) {
        console.log(err);
      }
    }

    fetchSuburbs();
  }, [])

  return (
    <div>

    </div>
  )
}

export default App
