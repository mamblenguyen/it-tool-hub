"use client";
import { useState } from "react";
import { XiangqiGame } from "./XiangqiGame";
import { OnlineGame } from "./OnlineGame";
export function XiangqiApp({userId}:{userId:string}){const[online,setOnline]=useState(false);return online?<OnlineGame kind="XIANGQI" userId={userId} onBack={()=>setOnline(false)}/>:<XiangqiGame onOnline={()=>setOnline(true)}/>;}
