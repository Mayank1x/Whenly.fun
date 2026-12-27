import Dashboard from "./dashboard";

export const metadata = {
  title: "Private insights | Whenly",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
};
export default function Insights() {
  return <Dashboard />;
}
