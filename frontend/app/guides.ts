export const subjects = [
  [
    "world-events",
    "World Events",
    "Treaties, elections and turning points in public life.",
    "The Berlin Wall crossings opened in November 1989. Germany reunited in October 1990. If a clue mentions the border opening, choose the earlier year.",
    "Which came first, German reunification or the end of the Soviet Union?",
    "Germany reunited in 1990. The Soviet Union dissolved in December 1991.",
  ],
  [
    "technology",
    "Technology",
    "From personal computers to the phones in our pockets.",
    "Watch for the difference between founding a company and launching a product. Microsoft began in 1975, nine years before Apple introduced the Macintosh.",
    "Did the iPhone and the App Store arrive together?",
    "No. Apple introduced the iPhone in 2007 and opened the App Store in 2008.",
  ],
  [
    "sports",
    "Sports",
    "World Cups, Olympic records and unforgettable finals.",
    "Use the host city as a time marker. Usain Bolt won the Olympic 100 and 200 metres in Beijing in 2008. London hosted the next Summer Games four years later.",
    "Where did India win its first men’s Cricket World Cup?",
    "At Lord’s in London in 1983. The venue is a useful way to distinguish that final from India’s 2011 win in Mumbai.",
  ],
  [
    "movies",
    "Movies",
    "Film releases, familiar casts and awards.",
    "A premiere, a wide release and an awards ceremony can all happen on different dates. Look for the country and the verb in the clue before entering a year.",
    "Which reached US theaters first, Jaws or Star Wars?",
    "Jaws arrived in 1975. The original Star Wars opened two years later in 1977.",
  ],
  [
    "music",
    "Music",
    "Chart hits, live performances and music history.",
    "A single can reach number one long after its release. If a clue mentions a chart, date the chart appearance. For a concert, look for the venue and lineup.",
    "How many years separated Woodstock and Live Aid?",
    "Sixteen. Woodstock took place in 1969. Live Aid linked stages in London and Philadelphia in 1985.",
  ],
  [
    "science",
    "Science",
    "Space missions, particle physics and discoveries.",
    "A spacecraft can take years to reach its destination. Both Voyagers left Earth in 1977 and flew past Jupiter in 1979. Check whether the clue describes launch or arrival.",
    "Did CERN find the Higgs boson when the collider first started?",
    "Four years separated the first beam in 2008 and the discovery announcement in 2012.",
  ],
  [
    "economy",
    "Economy",
    "New currencies, major companies and financial turning points.",
    "A currency can exist in bank accounts before anyone can carry it. The euro appeared in electronic payments in 1999 and in wallets in 2002.",
    "Which came first, the collapse of Enron or euro banknotes?",
    "Enron filed for bankruptcy in December 2001, just before euro cash entered circulation in January 2002.",
  ],
  [
    "pop-culture",
    "Pop Culture",
    "Books, games and the moments that shaped popular culture.",
    "For a series, look for the exact release named in the clue. A book and its screen adaptation can belong to different decades. For games, a launch in Japan may precede a release elsewhere.",
    "What connects the final Harry Potter novel and the first iPhone?",
    "Both arrived in 2007. Remembering a book alongside a device can help place two very different clues.",
  ],
];
export const stories = [
  {
    slug: "voyager",
    topic: 5,
    title: "Which Voyager launched first?",
    answer:
      "Voyager 2 left Earth on August 20, 1977. Voyager 1 followed on September 5, but reached Jupiter first.",
    steps: [
      [
        "1977",
        "Two launches, two paths",
        "The probes left just 16 days apart. Voyager 1 took a faster route, so the number on the spacecraft is a better guide to arrival order than launch order.",
      ],
      [
        "1979",
        "The race to Jupiter",
        "Voyager 1 flew past Jupiter in March. Voyager 2 followed in July. A clue about pictures taken during those flybys belongs two years after the launches.",
      ],
      [
        "1986 and 1989",
        "Beyond Saturn",
        "Voyager 2 went on to visit Uranus in 1986 and Neptune in 1989. A reference to either planet identifies the spacecraft even without its name.",
      ],
    ],
    question:
      "A photo shows Neptune up close during a Voyager flyby. Which year fits?",
    solution: "1989. Only Voyager 2 made the journey to Neptune.",
    sources: [
      [
        "NASA’s planetary voyage",
        "https://science.nasa.gov/mission/voyager/planetary-voyage/",
      ],
      [
        "Voyager 2 mission record",
        "https://science.nasa.gov/mission/voyager/voyager-2/",
      ],
    ],
  },
  {
    slug: "euro",
    topic: 6,
    title: "When did the euro begin?",
    answer:
      "The euro launched on January 1, 1999. Banknotes and coins entered circulation three years later, on January 1, 2002.",
    steps: [
      [
        "1999",
        "Money on a statement",
        "People could make electronic payments in euros while still buying groceries with francs, marks and other national currencies. A bank transfer and a cash purchase could tell different stories about the same day.",
      ],
      [
        "2002",
        "Money in a pocket",
        "Euro notes and coins arrived in twelve countries. A photograph of someone withdrawing new euro notes from a cash machine points to the cash changeover.",
      ],
      [
        "2007",
        "A different date for Slovenia",
        "Slovenia adopted the euro five years after the first cash rollout. When a question names a country, check whether it joined later.",
      ],
    ],
    question:
      "Could a customer have paid an invoice electronically in euros in 2000?",
    solution:
      "Yes. Electronic payments began in 1999, even though euro cash was still two years away in 2000.",
    sources: [
      [
        "European Central Bank currency timeline",
        "https://www.ecb.europa.eu/euro/intro/html/index.en.html",
      ],
    ],
  },
  {
    slug: "iphone",
    topic: 1,
    title: "Did the first iPhone have an App Store?",
    answer:
      "No. Apple introduced the iPhone in January 2007. The App Store opened on July 10, 2008, with 500 apps.",
    steps: [
      [
        "January 2007",
        "The introduction",
        "Apple demonstrated a phone that combined music playback, calling and internet access on a touchscreen. The demonstration in San Francisco is the event behind clues about the first unveiling.",
      ],
      [
        "June 2007",
        "The US release",
        "Customers in the United States could buy the phone months after the presentation. Built-in software already handled tasks such as browsing the web and checking mail.",
      ],
      [
        "July 2008",
        "A storefront for software",
        "The App Store gave developers a way to distribute software directly to customers. Think of the phone as the first milestone and its software marketplace as the second.",
      ],
    ],
    question: "Which year fits a clue about 500 apps available on opening day?",
    solution: "2008. The number describes the launch catalog of the App Store.",
    sources: [
      [
        "Apple’s original iPhone announcement",
        "https://www.apple.com/newsroom/2007/01/09Apple-Reinvents-the-Phone-with-iPhone/",
      ],
      [
        "Apple’s App Store retrospective",
        "https://www.apple.com/newsroom/2018/07/app-store-turns-10/",
      ],
    ],
  },
  {
    slug: "higgs-boson",
    topic: 5,
    title: "When was the Higgs boson discovered?",
    answer:
      "On July 4, 2012, two teams at CERN announced evidence of a new particle consistent with the Higgs boson. The collider’s first beam had circulated in 2008.",
    steps: [
      [
        "2008",
        "A beam completes the circuit",
        "On September 10, scientists steered a beam around the Large Hadron Collider’s 27-kilometre ring. This was a test of the machine. The experiments still needed collision data.",
      ],
      [
        "2012",
        "Two experiments see a signal",
        "ATLAS and CMS examined the particles left after collisions. Both teams found evidence for a new particle at about the same mass. Their separate measurements made the result much more convincing.",
      ],
      [
        "After the announcement",
        "Checking the identity",
        "Scientists studied how the particle behaved and how it decayed to test whether it matched the predictions for the Higgs boson. That explains the careful wording of the first announcement.",
      ],
    ],
    question:
      "A headline says the first beam has completed a lap of the ring. Is it announcing the discovery?",
    solution:
      "No. The first beam was in 2008, four years before the discovery announcement.",
    sources: [
      [
        "CERN’s first beam report",
        "https://home.cern/first-beam-in-the-lhc-accelerating-science",
      ],
      [
        "CERN on the Higgs boson",
        "https://home.cern/science/physics/higgs-boson",
      ],
    ],
  },
];
