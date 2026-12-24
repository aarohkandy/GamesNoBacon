// The modelled tram and lorry, fetched and parsed once for the street and for the nights.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

let street
/** public/dress/street/street.glb, credited in ATTRIBUTION.md. */
export const streetModel = () => street ??= new GLTFLoader().loadAsync('/dress/street/street.glb')
