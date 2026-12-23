/* ==========================================================================
   Atluri Family Tree — data
   Pedigree slots use Ahnentafel numbering:
     1 = Aarya, 2 = father, 3 = mother, 2n = father of n, 2n + 1 = mother of n.
   Add a person by adding a slot below (or with the in-app Edit / + buttons,
   then Export and paste the result here).
   Nothing in this file is guessed: every fact points at a source in SOURCES.
   ========================================================================== */

window.FAMILY = {
  rootName: "Aarya",
  familyName: "The Atluri Family",
  updated: "December 23, 2026",

  SOURCES: {
    S1: { title: "Family record given by Aarya Atluri, December 2026", type: "family",
          detail: "Names, relationships and hometown provided directly by Aarya Atluri." },
    S2: { title: "Wikipedia: Prasadampadu", type: "record", url: "https://en.wikipedia.org/wiki/Prasadampadu",
          detail: "Neighbourhood of Vijayawada, Vijayawada (rural) mandal, NTR district. Area 2.40 km²; population 13,941 (2011); PIN 521108; part of the Vijayawada metropolitan area under G.O. Ms. No. 104 (23 March 2017)." },
    S3: { title: "Census of India 2011: District Census Handbook, Krishna", type: "record",
          url: "http://www.censusindia.gov.in/2011census/dchb/2816_PART_B_DCHB_KRISHNA.pdf",
          detail: "Primary census source for Prasadampadu's village and mandal listing." },
    S4: { title: "Kamma Bidda: Surnames & Villages", type: "context", url: "https://kammabidda.weebly.com/surnames--villages.html",
          detail: "Community-compiled list: “Atluru/Atluri. Atluru village: Nasaraopeta (old name of Narasaraopeta).” A secondary source that explains the name but doesn't prove descent." },
    S5: { title: "Surname (house name) village/place list", type: "context", url: "http://royal-chowdarys.blogspot.com/2008/12/surname-house-name-villageplace-of.html",
          detail: "Community-compiled list: “Jasti. Jastipalli village: near Kamepalli, Khammam District.” Secondary source." },
    S6: { title: "Imperial Gazetteer Atlas of India (1908), Plate 42: Madras (Northern Section)", type: "record",
          url: "https://commons.wikimedia.org/wiki/File:IGI1908_Madras_Northern_Section.jpg",
          detail: "J. G. Bartholomew, Edinburgh Geographical Institute. Public domain. Shows Bezwada, Narasaraopet, Khammamett and the Kistna district." },
    S7: { title: "Wikipedia: Vijayawada; Prakasam Barrage; NTR district", type: "context", url: "https://en.wikipedia.org/wiki/Vijayawada",
          detail: "Regional history: Krishna district (1859), Andhra State (1953), Andhra Pradesh (1956), Prakasam Barrage (1957), NTR district (2022)." },
    S8: { title: "Registration of Births and Deaths Act, 1969", type: "context", url: "https://en.wikipedia.org/wiki/Registration_of_Births_and_Deaths_Act,_1969",
          detail: "Made birth and death registration compulsory across India. Earlier civil records are sparse." },
    S9: { title: "Wikimedia Commons photographs of Prasadampadu & Vijayawada", type: "record",
          url: "https://commons.wikimedia.org/wiki/File:AH-45_in_Prasadampadu.jpg",
          detail: "AH-45 in Prasadampadu (IM3847, CC BY-SA 4.0, 22 Jan 2017); AP village Prasadampadu (Kasubabu, CC BY-SA 3.0); Prakasam Barrage, Vijayawada (Lukejohn.t, CC BY-SA 4.0, 9 Jan 2015)." }
  },

  PEOPLE: {
    1: { name: "Aarya Atluri", tel: "ఆర్య అట్లూరి", born: "2002", living: true, conf: "family", src: ["S1"],
         story: "Aarya is at the center of this tree. On the father's side, Aarya is a grandchild of Madhusudhana Rao and Vijayalakshmi Atluri of Prasadampadu, on the edge of Vijayawada. On the mother's side, the tree runs through Radhika Kotturu to Sukumar Kotturu, and to Raghavaiah Jasti, Radhika's maternal grandfather.",
         events: [ { date: "2002", type: "Birth" }, { date: "Today", type: "Residence", place: "usa" } ] },
    2: { name: "Rambabu Atluri", tel: "రాంబాబు అట్లూరి", living: true, conf: "family", src: ["S1", "S2"],
         story: "Rambabu comes from Prasadampadu, a village on the Vijayawada–Eluru road that has since been absorbed into the city of Vijayawada. He is the son of Madhusudhana Rao and Vijayalakshmi Atluri. He and Radhika now make their home in the United States.",
         events: [ { type: "Native place", place: "prasadampadu" }, { date: "Today", type: "Residence", place: "usa" } ] },
    3: { name: "Radhika Atluri", maiden: "Kotturu", tel: "రాధిక (కొట్టూరు)", living: true, conf: "family", src: ["S1"],
         story: "Radhika is the daughter of Sukumar Kotturu. Her mother was a daughter of Raghavaiah Jasti, so two families meet in her: Kotturu on her father's side and Jasti on her mother's.",
         events: [ { date: "Today", type: "Residence", place: "usa" } ] },
    4: { name: "Madhusudhana Rao Atluri", tel: "మధుసూదనరావు అట్లూరి", conf: "family", src: ["S1"],
         story: "Madhusudhana Rao is Rambabu's father and the earliest Atluri the family has named so far. The family's roots are in Prasadampadu. Who his own father was is the next question for this branch, and the eldest relatives are the best people to ask.",
         events: [ { type: "Home", place: "prasadampadu" } ] },
    5: { name: "Vijayalakshmi Atluri", tel: "విజయలక్ష్మి అట్లూరి", conf: "family", src: ["S1"],
         story: "Vijayalakshmi is Rambabu's mother and Madhusudhana Rao's wife. Telugu women usually took their husband's house name at marriage. Her birth surname and native village would open a whole new branch of the tree.",
         events: [] },
    6: { name: "Sukumar Kotturu", tel: "సుకుమార్ కొట్టూరు", conf: "family", src: ["S1"],
         story: "Sukumar is Radhika's father. He married a daughter of Raghavaiah Jasti. His native village and his father's name are the next things to record on this side of the family.",
         events: [] },
    7: { name: "Radhika's mother", maiden: "Jasti", partial: true, tel: "జాస్తి", conf: "family", src: ["S1"],
         story: "Radhika's mother was a daughter of Raghavaiah Jasti and the wife of Sukumar Kotturu. Her first name hasn't been added yet. Click Edit to add it.",
         events: [] },
    14: { name: "Raghavaiah Jasti", tel: "రాఘవయ్య జాస్తి", conf: "family", src: ["S1", "S5"],
         story: "Raghavaiah Jasti is the father of Radhika's mother, which makes him Aarya's great-grandfather. Community surname lists trace the Jasti house name to Jastipalli, a village near Kamepalli in Khammam district. That explains where the name comes from, though not where this family lived.",
         events: [ { type: "Surname origin (tradition)", place: "jastipalli" } ] }
  },

  SIBLINGS: [
    { name: "Maurya Atluri", tel: "మౌర్య అట్లూరి", rel: "Brother", living: true, conf: "family", src: ["S1"],
      story: "Maurya is Aarya's brother.", events: [ { date: "Today", type: "Residence", place: "usa" } ] }
  ],

  PLACES: {
    prasadampadu: { name: "Prasadampadu", region: "Andhra Pradesh", tel: "ప్రసాదంపాడు", lat: 16.5194, lon: 80.6892, line: "atluri",
      desc: "A former village on the Vijayawada–Eluru road (AH-45), now part of Vijayawada. 2.40 km², 13,941 people in 2011.", src: "S2" },
    barrage: { name: "Vijayawada (Bezwada)", region: "Andhra Pradesh", tel: "విజయవాడ", lat: 16.5067, lon: 80.6047, line: "history",
      desc: "The city on the Krishna River that absorbed Prasadampadu. Spelled Bezwada on the 1908 map.", src: "S7" },
    atluru: { name: "Atluru, near Narasaraopet", region: "Palnadu · Andhra Pradesh", tel: "అట్లూరు", lat: 16.2360, lon: 80.0498, line: "atluri", approx: true,
      desc: "The village the Atluri house name comes from, according to community surname lists. The pin marks Narasaraopet.", src: "S4" },
    jastipalli: { name: "Jastipalli, near Kamepalli", region: "Khammam · Telangana", tel: "జాస్తిపల్లి", lat: 17.45, lon: 80.268, line: "jasti", approx: true,
      desc: "The village the Jasti house name comes from, according to community surname lists. The pin marks Kamepalli mandal.", src: "S5" },
    usa: { name: "United States", region: "Present day", tel: "అమెరికా", lat: 39.83, lon: -98.58, line: "atluri",
      desc: "Where the family lives today. The home address is deliberately left off this page.", src: "S1" }
  },

  /* Artifacts. kind: "image" uses src; kind: "doc" renders a typed record card.
     Annotation boxes are [x, y, w, h] as fractions of the image. */
  ARTIFACTS: [
    { id: "igi1908", kind: "image", src: "assets/igi1908-madras-north.jpg", w: 1280, h: 1051,
      title: "The Kistna country in 1908", date: "1908", eyebrow: "Imperial Gazetteer · 1908",
      credit: "Imperial Gazetteer Atlas of India, Plate 42 · J. G. Bartholomew · Public domain",
      body: "Here is the region of this family's names, a century ago. Bezwada sits on the Kistna (Krishna) River. Narasaraopet, near the Atluri name's home village, is a short way to the southwest in Guntur district. Khammamett lies to the north, near the village the Jasti name comes from.",
      people: [4, 14], places: ["barrage", "atluru", "jastipalli"], source: "S6",
      annotations: [
        { label: "Bezwada (Vijayawada)", box: [0.428, 0.66, 0.053, 0.022], note: "Bezwada, the old spelling of Vijayawada. Prasadampadu lies just to its east, on the road to Ellore (Eluru)." },
        { label: "Narasaraopet", box: [0.326, 0.698, 0.058, 0.02], note: "Narasaraopet, the town that community surname lists name for Atluru village, the source of the Atluri name." },
        { label: "Khammamett (Khammam)", box: [0.386, 0.574, 0.064, 0.022], note: "Khammamett. Kamepalli and Jastipalli, the home of the Jasti name, lie in this area." },
        { label: "Kistna district", box: [0.428, 0.643, 0.1, 0.02], note: "KISTNA: the district that held Bezwada and Prasadampadu from 1859 until NTR district was formed in 2022." },
        { label: "Palnad", box: [0.314, 0.664, 0.035, 0.019], note: "Palnad (Palnadu), the region that includes Narasaraopet." }
      ],
      compare: [ { label: "Bezwada in 1908 and Prasadampadu in 2017", with: "ah45" } ],
      text: { en: [
        "Imperial Gazetteer Atlas of India. Plate 42.",
        "MADRAS (NORTHERN SECTION). Scale 1:4,000,000 or 63.1 Miles to an Inch. English Miles.",
        "Native States coloured yellow. Railways opened and in construction. Canals.",
        "Place names legible near the family's places: Bezwada · Kistna · Guntur · Narasaraopet · Palnad · Khammamett · Ellore · Masulipatam · Mouths of the Kistna.",
        "The Edinburgh Geographical Institute. J. G. Bartholomew."
      ] } },

    { id: "ah45", kind: "image", src: "assets/prasadampadu-ah45.jpg", w: 960, h: 720,
      title: "The road through Prasadampadu", date: "Jan 22, 2017", eyebrow: "Photograph · 2017",
      credit: "“AH-45 in Prasadampadu” · IM3847 · CC BY-SA 4.0 · Wikimedia Commons",
      body: "Asian Highway 45, the old Vijayawada–Eluru road, runs through Prasadampadu. This photo was taken on January 22, 2017, two months before a government order made the village part of the Vijayawada metropolitan area.",
      people: [2, 4], places: ["prasadampadu"], source: "S9",
      annotations: [ { label: "AH-45 / Vijayawada–Eluru road", box: [0.25, 0.45, 0.5, 0.5], note: "This highway is how Prasadampadu connects to Vijayawada, about 4 km away." } ],
      compare: [ { label: "The same area on the 1908 map", with: "igi1908" } ],
      text: { en: [ "Photograph: AH-45 in Prasadampadu. Taken 22 January 2017 by Wikimedia Commons user IM3847. Licensed CC BY-SA 4.0." ] } },

    { id: "village", kind: "image", src: "assets/prasadampadu-village.jpg", w: 960, h: 720,
      title: "Prasadampadu from the main road", date: "Undated", eyebrow: "Photograph",
      credit: "“AP village Prasadampadu” · Kasubabu (te.wikipedia) · CC BY-SA 3.0 · Wikimedia Commons",
      body: "A view of Prasadampadu from the Vijayawada–Eluru main road. It was uploaded by a Telugu Wikipedia editor to illustrate the village article, back when it was still listed under Krishna district.",
      people: [2, 4], places: ["prasadampadu"], source: "S9", annotations: [],
      text: { en: [ "Photograph: Prasadampadu village, Krishna district, AP. View on main road (Vijayawada–Eluru road). Wikimedia Commons, CC BY-SA 3.0." ] } },

    { id: "barrage", kind: "image", src: "assets/prakasam-barrage.jpg", w: 960, h: 640,
      title: "Water for the delta", date: "1957", eyebrow: "Photograph · 2015",
      credit: "“Prakasham Barriage, Vijayawada” · Lukejohn.t · CC BY-SA 4.0 · Wikimedia Commons",
      body: "The Prakasam Barrage across the Krishna at Vijayawada was completed in 1957. Its canals water the delta farmland around villages like Prasadampadu, and the city that grew up around it later absorbed the village.",
      people: [4, 5], places: ["barrage"], source: "S7", annotations: [],
      text: { en: [ "Photograph: Prakasam Barrage, Vijayawada. Taken 9 January 2015 by Lukejohn.t. Licensed CC BY-SA 4.0." ] } },

    { id: "census", kind: "doc", style: "ledger", w: 560, h: 520,
      title: "Prasadampadu in the 2011 Census", date: "2011", eyebrow: "Census of India · 2011",
      credit: "Record summary of figures cited from the Census of India 2011 District Census Handbook, Krishna. Not a facsimile.",
      body: "In 2011 Prasadampadu was still counted as a village of Vijayawada (Rural) mandal in Krishna district, with 13,941 residents on 2.40 square kilometres.",
      people: [2, 4], places: ["prasadampadu"], source: "S3",
      annotations: [
        { label: "Population: 13,941", id: "pop", note: "Population at the 2011 Census." },
        { label: "Vijayawada (Rural) mandal", id: "mandal", note: "The mandal (sub-district) Prasadampadu belonged to." },
        { label: "Krishna district", id: "dist", note: "Krishna district until 2022, then NTR district." }
      ],
      fields: [ ["Name", "Prasadampadu"], ["Mandal", "<span data-a='mandal'>Vijayawada (Rural)</span>"], ["District", "<span data-a='dist'>Krishna</span>"], ["State", "Andhra Pradesh"],
                ["Area", "2.40 km²"], ["Population", "<span data-a='pop'>13,941</span>"], ["Elevation", "21 m"], ["PIN", "521108"] ],
      text: { en: [ "Census of India 2011, District Census Handbook, Krishna. Prasadampadu: Vijayawada (Rural) mandal, Krishna district, Andhra Pradesh. Area 2.40 km². Population 13,941. Elevation 21 m. PIN code 521108." ] } },

    { id: "go104", kind: "doc", style: "order", w: 560, h: 420,
      title: "The village becomes the city", date: "Mar 23, 2017", eyebrow: "G.O. Ms. No. 104 · 2017",
      credit: "Record summary of the order as cited by Wikipedia. The original order wasn't reviewed.",
      body: "A 2017 order of the Municipal Administration & Urban Development Department made Prasadampadu part of the Vijayawada metropolitan area. The village Rambabu came from became part of the city.",
      people: [2, 4], places: ["prasadampadu"], source: "S2",
      annotations: [ { label: "March 23, 2017", id: "date", note: "Date of the order." }, { label: "Vijayawada metropolitan area", id: "metro", note: "The area Prasadampadu was added to." } ],
      text: { en: [ "Government of Andhra Pradesh, Municipal Administration & Urban Development Department. G.O. Ms. No. 104, dated 23-03-2017. Summary: Prasadampadu included in the Vijayawada metropolitan area." ] } },

    { id: "atluri-strip", kind: "doc", style: "strip", w: 620, h: 120,
      title: "Where the name Atluri comes from", date: "Tradition", eyebrow: "Surname registry",
      credit: "Quoted verbatim from Kamma Bidda, “Surnames & Villages.” Community-compiled secondary source.",
      body: "Telugu house names usually come from an ancestral village. This registry entry traces Atluri to Atluru village, near Narasaraopet. It explains the name, but it isn't evidence of exactly where or when this family lived there.",
      people: [4, 2], places: ["atluru"], source: "S4",
      annotations: [ { label: "Atluru village", id: "v", note: "The village the house name comes from." }, { label: "Nasaraopeta", id: "n", note: "An old spelling of Narasaraopet." } ],
      line: "13 &nbsp; Atluru/Atluri &nbsp;&nbsp;&nbsp; <span data-a='v'>Atluru village</span>: <span data-a='n'>Nasaraopeta</span> (old name of Narasaraopeta)",
      text: { en: [ "13. Atluru/Atluri. Atluru village: Nasaraopeta (old name of Narasaraopeta)." ],
              te: [ "13. అట్లూరు/అట్లూరి. అట్లూరు గ్రామం: నసరావుపేట (నరసరావుపేట పాత పేరు)." ] } },

    { id: "jasti-strip", kind: "doc", style: "strip", w: 620, h: 120,
      title: "Where the name Jasti comes from", date: "Tradition", eyebrow: "Surname registry",
      credit: "Quoted verbatim from “Surname (House name) Village/Place.” Community-compiled secondary source.",
      body: "The same kind of registry traces the Jasti house name, which is Raghavaiah Jasti's family, to Jastipalli near Kamepalli in Khammam district.",
      people: [14, 7], places: ["jastipalli"], source: "S5",
      annotations: [ { label: "Jastipalli village", id: "v", note: "The village the house name comes from." } ],
      line: "95 &nbsp; Jasti &nbsp;&nbsp;&nbsp; <span data-a='v'>Jastipalli village</span>: near Kamepalli, Khammam District",
      text: { en: [ "95. Jasti. Jastipalli village: near Kamepalli, Khammam District." ],
              te: [ "95. జాస్తి. జాస్తిపల్లి గ్రామం: కామేపల్లి దగ్గర, ఖమ్మం జిల్లా." ] } },

    { id: "family-card", kind: "doc", style: "card", w: 520, h: 560,
      title: "What the family remembers", date: "Dec 2026", eyebrow: "Family record · 2026",
      credit: "Family testimony recorded December 2026.",
      body: "This tree starts from what Aarya knows: eight names across four generations and two family lines. Every other record on this site was found by working outward from these names.",
      people: [1, 2, 3, 4, 5, 6, 14], places: ["prasadampadu", "usa"], source: "S1",
      annotations: [ { label: "Rambabu Atluri, of Prasadampadu", id: "r", note: "The family's hometown in India." }, { label: "Raghavaiah Jasti", id: "j", note: "Mother's mother's father: the oldest generation named so far." } ],
      rows: [ ["Self", "Aarya Atluri, b. 2002"], ["Brother", "Maurya Atluri"], ["Father", "<span data-a='r'>Rambabu Atluri, of Prasadampadu</span>"],
              ["Grandfather", "Madhusudhana Rao Atluri"], ["Grandmother", "Vijayalakshmi Atluri"], ["Mother", "Radhika (née Kotturu)"],
              ["Mother's father", "Sukumar Kotturu"], ["Mother's mother's father", "<span data-a='j'>Raghavaiah Jasti</span>"] ],
      text: { en: [ "Self: Aarya Atluri, born 2002. Brother: Maurya Atluri. Father: Rambabu Atluri, of Prasadampadu, Andhra Pradesh. Grandparents: Madhusudhana Rao Atluri and Vijayalakshmi Atluri. Mother: Radhika, née Kotturu. Mother's father: Sukumar Kotturu. Mother's mother's father: Raghavaiah Jasti." ],
              te: [ "ఆర్య అట్లూరి (2002). సోదరుడు: మౌర్య అట్లూరి. తండ్రి: రాంబాబు అట్లూరి, ప్రసాదంపాడు. తాత: మధుసూదనరావు అట్లూరి. నాయనమ్మ: విజయలక్ష్మి అట్లూరి. తల్లి: రాధిక (కొట్టూరు). తాతయ్య (అమ్మ తండ్రి): సుకుమార్ కొట్టూరు. అమ్మమ్మ తండ్రి: రాఘవయ్య జాస్తి." ] } },

    { id: "rbd1969", kind: "doc", style: "order", w: 560, h: 420,
      title: "When the records begin", date: "1969", eyebrow: "Act No. 18 of 1969",
      credit: "Summary of the Registration of Births and Deaths Act, 1969.",
      body: "Birth and death registration only became compulsory across India in 1969. That's why the generations before Aarya's grandparents have to be found in family memory, horoscopes, land records and temple registers, not civil certificates.",
      people: [4, 5, 6, 14], places: [], source: "S8",
      annotations: [ { label: "Compulsory registration", id: "c", note: "Registration of every birth and death became compulsory." } ],
      text: { en: [ "The Registration of Births and Deaths Act, 1969 (Act No. 18 of 1969) made the registration of births and deaths compulsory throughout India." ] } }
  ],

  EVENTS: [
    { year: "1859", title: "A new district on the Krishna", kind: "context", art: "igi1908", people: [], place: "barrage",
      story: "The Machilipatnam and Guntur districts were reorganized into Krishna district. For the next 163 years, Prasadampadu's address would read “Krishna district.”" },
    { year: "1908", title: "Three names on one map", kind: "record", art: "igi1908", people: [4, 14], place: "barrage",
      story: "Plate 42 of the Imperial Gazetteer Atlas shows Bezwada on the Kistna, Narasaraopet to its southwest and Khammamett to its north. Those are the places this family's home and two of its house names point to." },
    { year: "1953", title: "Andhra State", kind: "context", people: [], story: "The first Indian state formed on linguistic lines was created for Telugu speakers.", compact: true },
    { year: "1956", title: "Andhra Pradesh", kind: "context", people: [], story: "Andhra State merged with the Telugu-speaking districts of Hyderabad State.", compact: true },
    { year: "1957", title: "Water for the delta", kind: "context", art: "barrage", people: [4, 5], place: "barrage",
      story: "The Prakasam Barrage was completed across the Krishna at Vijayawada. Its canals fed the delta farms around Prasadampadu." },
    { year: "1969", title: "When the records begin", kind: "context", art: "rbd1969", people: [4, 5, 6, 14],
      story: "Registering births and deaths became compulsory across India. Older generations have to be found in other places." },
    { year: "Gen. III", title: "Raghavaiah Jasti", kind: "family", art: "jasti-strip", people: [14, 7], place: "jastipalli",
      story: "Raghavaiah Jasti, the father of Radhika's mother, is the oldest generation named in the tree so far. His house name traces to Jastipalli, near Kamepalli." },
    { year: "Gen. II", title: "Two households", kind: "family", art: "atluri-strip", people: [4, 5, 6, 7], place: "prasadampadu",
      story: "In Prasadampadu, Madhusudhana Rao and Vijayalakshmi Atluri raised Rambabu. Elsewhere, Sukumar Kotturu and his wife, Raghavaiah Jasti's daughter, raised Radhika." },
    { year: "Gen. I", title: "Atluri and Kotturu", kind: "family", art: "family-card", people: [2, 3],
      story: "Rambabu Atluri of Prasadampadu and Radhika Kotturu married, joining the Atluri, Kotturu and Jasti families. They later made their home in the United States." },
    { year: "2002", title: "Aarya", kind: "family", art: "family-card", people: [1], place: "usa",
      story: "Aarya Atluri was born. Aarya's brother is Maurya Atluri." },
    { year: "2011", title: "A village of 13,941", kind: "record", art: "census", people: [2, 4], place: "prasadampadu",
      story: "The census counted Prasadampadu as a village of Vijayawada (Rural) mandal, 2.40 square kilometres with 13,941 people." },
    { year: "2017", title: "The village becomes the city", kind: "record", art: "go104", people: [2, 4], place: "prasadampadu",
      story: "G.O. Ms. No. 104 made Prasadampadu part of the Vijayawada metropolitan area. A photographer captured its main road that January." },
    { year: "2022", title: "NTR district", kind: "context", people: [], place: "prasadampadu", compact: true,
      story: "NTR district was carved out of Krishna district, and Prasadampadu's district name changed." },
    { year: "2026", title: "The archive begins", kind: "family", art: "family-card", people: [1, 2, 3, 4, 5, 6, 14],
      story: "Aarya wrote down the names the family remembers, and this archive was built around them." }
  ]
};
