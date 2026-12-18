import "./style.css";
export const metadata = { title: "Meta Creative Score" };
import { connection } from "next/server";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
