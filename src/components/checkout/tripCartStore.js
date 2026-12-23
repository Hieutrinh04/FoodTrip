import {createContext,useContext} from 'react'
export const TripCartContext=createContext(null)
export const useTripCart=()=>useContext(TripCartContext)
