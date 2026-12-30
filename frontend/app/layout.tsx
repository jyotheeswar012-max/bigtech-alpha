import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'BigTech Alpha — Market intelligence',description:'Research technology equities with source-attributed market history, reported financials and transparent historical analytics.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
