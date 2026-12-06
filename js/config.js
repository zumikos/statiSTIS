const SEASONS = [2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027];
const DEFAULT_SEASON = Math.max(...SEASONS);
const SITE_NAME = "statiSTIS";
const LAST_UPDATED_DATE = "06. 12. 2026";
const LATEST_RANKING_DATE = "06. 12. 2026 20:00";
const NEXT_RANKING_DATE = "03. 01. 2026 ve 20:00";
const TABLE_PAGE_LENGTHS = [50, 100, 500, 1000];
const MOVERS_STR_MIN_VALUES = [800, 1200, 1600, 2000];
const PLAYER_SEXES = [
    { value: "all", label: "Všichni" },
    { value: "M", label: "Muži" },
    { value: "Z", label: "Ženy" }
];
const YOUTH_AGES = [21, 19, 17, 15, 13, 11];
const PLAYER_GROUPS = [
    ...PLAYER_SEXES.map(sex => ({
        value: sex.value,
        label: sex.label,
        sex: sex.value === "all" ? null : sex.value,
        age: null
    })),
    ...YOUTH_AGES.flatMap(age => [
        { value: `U${age}M`, label: `U${age}M`, sex: "M", age },
        { value: `U${age}Z`, label: `U${age}Ž`, sex: "Z", age }
    ])
];
const ASSOCIATIONS = [
    { value: "all", label: "Všechny", name: null },
    { value: "A", label: "A", name: "Pražský" },
    { value: "S", label: "S", name: "Středočeský" },
    { value: "C", label: "C", name: "Jihočeský" },
    { value: "P", label: "P", name: "Plzeňský" },
    { value: "K", label: "K", name: "Karlovarský" },
    { value: "U", label: "U", name: "Ústecký" },
    { value: "L", label: "L", name: "Liberecký" },
    { value: "H", label: "H", name: "Kralovéhradecký" },
    { value: "E", label: "E", name: "Pardubický" },
    { value: "J", label: "J", name: "Vysočina" },
    { value: "B", label: "B", name: "Jihomoravský" },
    { value: "M", label: "M", name: "Olomoucký" },
    { value: "T", label: "T", name: "Moravskoslezský" },
    { value: "Z", label: "Z", name: "Zlínský" }
];
const TABLE_LANGUAGE = {
    thousands: " ",
    info: "Zobrazeno _START_ až _END_ z _TOTAL_ záznamů",
    infoEmpty: "Žádné záznamy",
    infoFiltered: "(filtrováno z celkem _MAX_ záznamů)",
    zeroRecords: "Nenalezeny žádné záznamy",
    emptyTable: "Tabulka neobsahuje žádná data"
};

const PLAYER_NAME_OVERRIDES = {
    "LIAO Ting-Yao": "Liao Ting-Yao",
    "Gómez Alejandro Gustavo": "Gómez Gustavo"
};

// Pouze názvy, které nelze bezpečně vyřešit obecnými pravidly níže.
const TEAM_NAME_OVERRIDES = {
    "Klub přátel školy při Střední průmyslové škole Zengrova 1, Ostrava-Vítkovice, z.s.": "KST Zengrovka",
    "Klub stolního tenisu a plavání Karviná, z.s.": "KSTP Karviná",
    "KOC - Sušice, stolní tenis, z.s.": "KOC Sušice",
    "KST NOVÝ JIČÍN, z.s.": "KST Nový Jičín",
    "MK Řeznovice, oddíl stolního tenisu Sportovního  klubu Řeznovice, z.s.": "MK Řeznovice",
    "SK SVINOV z.s.": "SK Svinov",
    "Stavební fakulta SK Kotlářka El Niňo Praha": "SF SKK El Niňo Praha",
    "Stolní tenis Bystřice pod Lopeníkem z.s.": "ST Bystřice pod Lopeníkem",
    "Stolní tenis Sever Žatec z.s.": "ST Sever Žatec",
    "Tělovýchovná jednota SOKOL KOBYLÍ z.s.": "TJ Sokol Kobylí",
    "TJ Jiskra Kamenický Šenov, Sokolská 629, z.s.": "TJ Jiskra Kamenický Šenov",
    "TJ EMĚ MĚLNÍK, z.s.": "TJ MĚLNÍK",
    "TJ Sokol PP Hradec Králové 2": "TJ Sokol PP Hradec Králové",
    "TJ TATRAN SEDLČANY, z.s.": "TJ Tatran Sedlčany",
    "TTC ELIZZA PRAHA, z.s.": "TTC Elizza Praha",
    "TTC FRÝDLANT, z.s.": "TTC Frýdlant"
};

const TEAM_NAME_REPLACEMENTS = [
    [/Sbor dobrovolných hasičů/gi, "SDH"],
    [/Dům dětí a mládeže/gi, "DDM"],
    [/^Dělnická tělocvičná jednota\b/i, "DTJ"],
    [/^Sportovní klub stolního tenisu\b/i, "SKST"],
    [/^Sportovní klub policie\b/i, "SKP"],
    [/^Sportovního klubu\b/i, "SK"],
    [/^Klub stolního tenisu\b/i, "KST"],
    [/^Městský sportovní klub\b/i, "MSK"],
    [/^Vysokoškolský sportovní klub\b/i, "VSK"],
    [/^Sportovní klub\b/i, "SK"],
    [/^(?:Tělovýchovná|Tělocvičná|Tělocvična) jednota\b/i, "TJ"],
    [/^(?:Table Tennis Club|TableTenisClub|TT Club)\b/i, "TTC"],
    [/^Stolní tenis club\b/i, "STC"],
    [/^T\.?\s*J\.?/i, "TJ"]
];
