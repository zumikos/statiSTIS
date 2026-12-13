const teamFinderInput = document.getElementById("team-finder-input");
const teamFinderStatus = document.getElementById("team-finder-status");
const teamFinderResults = document.getElementById("team-finder-results");
let teamFinderPromise;

function loadHistoricalTeams() {
    if (!teamFinderPromise) {
        teamFinderPromise = Promise.all(SEASONS.slice().reverse().map(async season => {
            const rows = await loadCsv(`csv/ranking_${season - 1}_${season}.csv`);
            const teams = new Map();
            for (const row of rows) {
                if (!row.ID || !row["Oddíl"]) continue;
                const name = formatTeamName(row["Oddíl"]);
                if (!teams.has(name)) teams.set(name, { name, season, playerCount: 0, associations: new Set() });
                const team = teams.get(name);
                team.playerCount += 1;
                const association = formatAssociationName(row["Kraj"]);
                if (association) team.associations.add(association);
            }
            return [...teams.values()];
        })).then(seasonTeams => {
            const latest = new Map();
            seasonTeams.forEach(teams => teams.forEach(team => {
                if (!latest.has(team.name)) latest.set(team.name, team);
            }));
            return [...latest.values()].sort((a, b) => a.name.localeCompare(b.name, "cs"));
        });
    }
    return teamFinderPromise;
}

function teamSearchMatches(name, query) {
    const normalizedName = normalizeText(name);
    const normalizedQuery = normalizeText(query);
    if (normalizedName.includes(normalizedQuery)) return true;
    if (normalizeText(normalizedQuery, true) !== normalizedQuery) return false;
    return normalizeText(normalizedName, true).includes(normalizeText(normalizedQuery, true));
}

function renderTeamResults(teams, query) {
    teamFinderResults.replaceChildren();
    const matches = teams.filter(team => teamSearchMatches(team.name, query));
    matches.slice(0, 100).forEach(team => {
        const row = document.createElement("div");
        row.className = "team-finder-result";
        const link = createTeamProfileLink(team.name, { sezona: team.season });
        const details = document.createElement("span");
        details.textContent = `Svaz: ${[...team.associations].join(", ") || "—"}, Počet hráčů: ${formatThousands(team.playerCount)}`;
        row.append(link, details);
        teamFinderResults.appendChild(row);
    });
    teamFinderStatus.textContent = matches.length
        ? `Nalezeno oddílů: ${matches.length}${matches.length > 100 ? " (zobrazeno prvních 100)" : ""}`
        : "Žádný oddíl nebyl nalezen.";
}

async function searchTeams(query) {
    if (query.trim().length < 2) {
        teamFinderResults.replaceChildren();
        teamFinderStatus.textContent = "Zadejte alespoň dva znaky.";
        return;
    }
    teamFinderStatus.textContent = "Načítám seznam oddílů…";
    try {
        renderTeamResults(await loadHistoricalTeams(), query.trim());
    } catch {
        teamFinderStatus.textContent = "Seznam oddílů se nepodařilo načíst. Zkuste stránku obnovit.";
    }
}

teamFinderInput.addEventListener("input", () => searchTeams(teamFinderInput.value));
document.getElementById("team-finder-form").addEventListener("submit", event => {
    event.preventDefault();
    searchTeams(teamFinderInput.value);
});
