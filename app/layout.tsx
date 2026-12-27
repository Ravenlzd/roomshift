import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:"ROOMSHIFT — Your room, your next era",description:"Reimagine your room with a photorealistic interior design concept tailored to your space.",applicationName:"ROOMSHIFT"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
