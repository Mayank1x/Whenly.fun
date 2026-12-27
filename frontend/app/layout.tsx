import "@fontsource-variable/dm-sans/index.css";

import "./atlas.css";
import { Analytics } from "./analytics";
import { PlayerShell } from "./ui";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        {" "}
        <script
          dangerouslySetInnerHTML={{
            __html: `if(location.pathname==="/"){window.whenlyDaily = fetch("/api/v1/daily", {method:"POST",priority:"high", cache:"no-store",headers:{"X-Whenly":"1","Content-Type":"application/json"},body:"{}"}).catch(()=>null);window.whenlyProfile=window.whenlyDaily.then(r=>r?.ok?r.clone().json():null).then(d=>{
if(d&&!d.result&&d.clues?.length){
 const display=()=>{const el=document.getElementById("opening-clue");if(el)el.textContent=d.clues[d.clues.length-1].text};
 if(document.getElementById("opening-clue")) display();else if(document.readyState==="loading") {const observer=new MutationObserver(()=>{if(document.getElementById("opening-clue")){display();observer.disconnect()}});observer.observe(document.documentElement,{childList:true,subtree:true});document.addEventListener("DOMContentLoaded",()=>observer.disconnect(),{once:true})}
}return d?.profile}).catch(()=>null)}`,
          }}
        />
      </head>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{const t=localStorage.theme;document.documentElement.dataset.theme=t==='system'?t:t==='dark'||t==='midnight'?'dark':'light'}catch{}",
          }}
        />
        <PlayerShell>{children}</PlayerShell>
        <Analytics />
        <footer>
          <span>Whenly</span>
          {[
            "How to play",
            "Archive",
            "History",
            "About",
            "Privacy",
            "Terms",
            "Contact",
          ].map((x) => (
            <a key={x} href={"/" + x.toLowerCase().replaceAll(" ", "-")}>
              {x}
            </a>
          ))}
        </footer>
      </body>
    </html>
  );
}
import { base } from "./site";
const title = "Whenly – Daily Guess the Year Game",
  description =
    "Play Whenly, a free daily history quiz. Guess three mystery years from clues about world events, music, movies and sports, or practice by category.";
export const metadata = {
  metadataBase: new URL(base),
  title,
  description,
  icons: {
    icon: [{ url: "/favicon.png", sizes: "96x96", type: "image/png" }],
    apple: "/apple-touch-icon.png",
  },
  alternates: { canonical: "/" },
  openGraph: {
    title,
    description,
    type: "website",
    siteName: "Whenly",
    url: base,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/opengraph-image"],
  },
};
