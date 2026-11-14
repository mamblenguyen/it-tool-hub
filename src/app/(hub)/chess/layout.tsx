import type { Metadata } from "next";
import { requireToolPage } from "@/core/auth/session";
export const metadata:Metadata={title:"Cờ vua",robots:{index:false}};export const dynamic="force-dynamic";
export default async function Layout({children}:{children:React.ReactNode}){await requireToolPage("chess","/chess");return <main className="mx-auto max-w-[1600px] px-3 py-4 md:px-5">{children}</main>;}
