"use client";
import { useState } from "react";
import { ChessGame } from "./ChessGame";
import { OnlineGame } from "./OnlineGame";
export function ChessApp({userId}:{userId:string}){const[online,setOnline]=useState(false);return online?<OnlineGame kind="CHESS" userId={userId} onBack={()=>setOnline(false)}/>:<ChessGame onOnline={()=>setOnline(true)}/>;}
