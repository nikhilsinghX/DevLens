import "@xyflow/react/dist/style.css";
import "./globals.css";
export const metadata = { title: "DevLens | Local workspace" };

export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
