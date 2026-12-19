const SEARCH_RESULTS_PER_PAGE = 50;
const csvCache = new Map();

function loadCsv(csvFile) {
    if (!csvCache.has(csvFile)) {
        csvCache.set(csvFile, new Promise((resolve, reject) => {
            Papa.parse(csvFile, {
                download: true,
                header: true,
                dynamicTyping: true,
                skipEmptyLines: true,
                complete: results => resolve(results.data),
                error: reject
            });
        }));
    }
    return csvCache.get(csvFile);
}

function formatSeason(year) {
    return `${year - 1}/${String(year).slice(-2)}`;
}

function formatRankingDate(year) {
    return year === DEFAULT_SEASON ? LATEST_RANKING_DATE.split(/\s+/).slice(0, 3).join(" ") : `01. 08. ${year}`;
}

function formatPlayerName(name) {
    return PLAYER_NAME_OVERRIDES[name] || name;
}

function formatAssociationName(name) {
    if (!name) return "";
    return String(name)
        .replace(/^KSST\s+/i, "")
        .replace(/\s+SST$/i, "")
        .trim();
}

function formatThousands(value, signed = false) {
    if (value === null || value === undefined || value === "") return "—";
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value);
    const formatted = number.toLocaleString("cs-CZ");
    return signed && number > 0 ? `+${formatted}` : formatted;
}

function formatRank(value) {
    const formatted = formatThousands(value);
    return formatted === "—" ? formatted : `${formatted}.`;
}

function renderThousands(value, type) {
    return type === "display" ? formatThousands(value) : value;
}

function formatRatingChange(value) {
    return formatThousands(value, true);
}

function latestPlayerRating(player) {
    for (const season of [...SEASONS].reverse()) {
        const value = player[`${season} STR`];
        if (value === null || value === undefined || value === "") continue;
        const rating = Number(value);
        if (Number.isFinite(rating)) return { rating, season };
    }
    return null;
}

function strWinProbability(firstRating, secondRating) {
    return 1 / (1 + 10 ** ((secondRating - firstRating) / 400));
}

function renderRatingChange(value, type) {
    return type === "display" ? formatRatingChange(value) : value;
}

function createPlayerProfileLink(playerId, playerName) {
    const link = document.createElement("a");
    link.className = "player-profile-link";
    link.href = `hledat-hrace.html?ID=${encodeURIComponent(playerId)}`;
    link.textContent = playerName;
    return link;
}

function renderPlayerProfileLink(playerName, type, row) {
    return type === "display"
        ? createPlayerProfileLink(row.ID, playerName)
        : playerName;
}

function createTeamProfileLink(teamName, additionalParameters = {}) {
    const link = document.createElement("a");
    link.className = "team-profile-link";
    const parameters = new URLSearchParams({ oddil: teamName, ...additionalParameters });
    link.href = `oddily.html?${parameters}`;
    link.textContent = teamName;
    return link;
}

function renderTeamProfileLink(teamName, type) {
    return type === "display" ? createTeamProfileLink(teamName) : teamName;
}

function formatPlayerSearchDetails(player) {
    const teamName = formatTeamName(player["Oddíl"]) || "oddíl neuveden";
    const birthYear = player["Rok narození"] || "neuveden";
    return `Oddíl: ${teamName}, ročník: ${birthYear}`;
}

function getPlayerAgeCategory(birthYear, season) {
    const year = Number(birthYear);
    if (!Number.isFinite(year)) return "—";
    if (year < season - 21) return "dospělí";

    const categoryAge = YOUTH_AGES.find(age => year <= season - age + 1);
    return categoryAge ? `U${categoryAge}` : "U11";
}

function formatTeamName(name) {
    if (!name) return name;
    if (TEAM_NAME_OVERRIDES[name]) return TEAM_NAME_OVERRIDES[name];

    let formattedName = String(name)
        .replace(/^\s*(?:z\.?\s*s\.?\s*|(?:zapsaný\s+spolek|spolek)\s+)/i, "")
        .replace(/^Oddíl stolního tenisu\s+/i, "")
        .replace(/\s*,?\s*(?:pobočný\s+spolek|spolek|z\.?\s*s\.?|o\.?\s*s\.?|příspěvková(?:\s+organiz(?:ace)?)?)\.?\s*$/i, "")
        .replace(/\s*,?\s*(?:z\.?\s*s\.?\s*)?(?:-\s*)?(?:(?:oddíl|klub)\s+stolního\s+tenisu|stolní\s+tenis)\s*$/i, "")
        .replace(/\s*,\s*/g, ", ")
        .replace(/\s+/g, " ")
        .trim();

    TEAM_NAME_REPLACEMENTS.forEach(([pattern, replacement]) => {
        formattedName = formattedName.replace(pattern, replacement).trim();
    });

    return formattedName;
}

function normalizeText(value, removeDiacritics = false) {
    let text = String(value ?? "").trim().toLocaleLowerCase("cs");
    if (removeDiacritics) {
        text = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }
    return text;
}

function teamSearchMatches(name, query) {
    const normalizedName = normalizeText(name);
    const normalizedQuery = normalizeText(query);
    if (normalizedName.includes(normalizedQuery)) return true;
    if (normalizeText(normalizedQuery, true) !== normalizedQuery) return false;
    return normalizeText(normalizedName, true).includes(normalizeText(normalizedQuery, true));
}

function buildTeamSeasonRanks(rows) {
    const seasons = new Map();
    rows.forEach(row => {
        const name = formatTeamName(row["Oddíl"]);
        const season = Number(row["Sezóna"]);
        if (!name || !Number.isFinite(season)) return;
        if (!seasons.has(season)) seasons.set(season, new Map());
        const teams = seasons.get(season);
        const team = teams.get(name) || {
            name,
            players: 0,
            bestPlayerRank: Infinity,
            maxRating: -Infinity,
            topRatings: []
        };
        team.players += Number(row["Počet hráčů"]) || 0;
        team.bestPlayerRank = Math.min(team.bestPlayerRank, Number(row["Nejlepší pořadí v ČR"]));
        team.maxRating = Math.max(team.maxRating, Number(row["Maximální STR"]));
        for (let position = 1; position <= 4; position += 1) {
            const value = row[`STR hráč ${position}`];
            const rating = Number(value);
            if (value !== "" && value !== null && value !== undefined && Number.isFinite(rating)) {
                team.topRatings.push(rating);
            }
        }
        teams.set(name, team);
    });

    seasons.forEach(teams => {
        const ranking = [...teams.values()].map(team => {
            const topRatings = team.topRatings.sort((a, b) => b - a).slice(0, 4);
            team.rating = Math.round(topRatings.reduce((sum, value) => sum + value, 0) / topRatings.length);
            return team;
        }).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name, "cs"));
        let previousRating;
        let previousRank;
        ranking.forEach((team, index) => {
            team.rank = team.rating === previousRating ? previousRank : index + 1;
            previousRating = team.rating;
            previousRank = team.rank;
        });
    });
    return seasons;
}

let playerIndexPromise;
const playerProfilePromises = new Map();
let seasonSummaryPromise;
let playerRankCountsPromise;
const playerScopeRanksPromises = new Map();
const playerMoverRanksPromises = new Map();

function loadSeasonSummary() {
    if (!seasonSummaryPromise) {
        seasonSummaryPromise = loadCsv("csv/player_count.csv");
    }
    return seasonSummaryPromise;
}

function loadPlayerRankCounts() {
    if (!playerRankCountsPromise) {
        playerRankCountsPromise = loadCsv("csv/player_ranks_counts.csv");
    }
    return playerRankCountsPromise;
}

function loadPlayerScopeRanks(scope) {
    if (!playerScopeRanksPromises.has(scope)) {
        playerScopeRanksPromises.set(
            scope,
            loadCsv(`csv/player_ranks_${scope}.csv`).then(rows =>
                new Map(rows.map(row => [String(row.ID), row]))
            )
        );
    }
    return playerScopeRanksPromises.get(scope);
}

function loadPlayerMoverRanks(strMinimum) {
    if (!playerMoverRanksPromises.has(strMinimum)) {
        playerMoverRanksPromises.set(
            strMinimum,
            loadCsv(`csv/player_mover_ranks_STR${strMinimum}.csv`).then(rows =>
                new Map(rows.map(row => [String(row.ID), row]))
            )
        );
    }
    return playerMoverRanksPromises.get(strMinimum);
}

function loadPlayerIndex() {
    if (!playerIndexPromise) {
        playerIndexPromise = loadCsv("csv/player_index.csv")
            .then(data => data
                .filter(player => player.ID !== undefined)
                .map(player => ({
                    ...player,
                    "Hráč": formatPlayerName(player["Hráč"])
                }))
            );
    }

    return playerIndexPromise;
}

async function loadPlayer(playerId) {
    const id = String(playerId);
    const playerIndex = await loadPlayerIndex();
    const indexedPlayer = playerIndex.find(player => String(player.ID) === id);
    if (!indexedPlayer) return null;

    const group = String(indexedPlayer.Skupina).padStart(2, "0");
    if (!playerProfilePromises.has(group)) {
        playerProfilePromises.set(
            group,
            loadCsv(`csv/players/${group}.csv`).then(data => data.map(player => ({
                ...player,
                "Hráč": formatPlayerName(player["Hráč"])
            })))
        );
    }
    const players = await playerProfilePromises.get(group);
    return players.find(player => String(player.ID) === id) || null;
}

function playerMatchPriority(player, queryText) {
    const name = String(player["Hráč"] ?? "").trim();
    const surname = name.split(/\s+/)[0] || "";
    const queryWords = queryText.split(/\s+/).filter(Boolean);
    const reversedQuery = queryWords.length > 1 ? [...queryWords].reverse().join(" ") : queryText;
    const nameLower = name.toLocaleLowerCase("cs");
    const surnameLower = surname.toLocaleLowerCase("cs");
    const queryLower = queryText.toLocaleLowerCase("cs");
    const reversedLower = reversedQuery.toLocaleLowerCase("cs");
    const normalizedName = normalizeText(name, true);
    const normalizedSurname = normalizeText(surname, true);
    const normalizedQuery = normalizeText(queryText, true);
    const normalizedReversed = normalizeText(reversedQuery, true);

    if (surname === queryText) return 0;
    if (surnameLower === queryLower) return 1;
    if (name === queryText || name === reversedQuery) return 2;
    if (nameLower === queryLower || nameLower === reversedLower) return 3;
    if (name.startsWith(queryText) || name.startsWith(reversedQuery)) return 4;
    if (nameLower.startsWith(queryLower) || nameLower.startsWith(reversedLower)) return 5;
    if (name.includes(queryText) || name.includes(reversedQuery)) return 6;
    if (nameLower.includes(queryLower) || nameLower.includes(reversedLower)) return 7;
    if (normalizedSurname === normalizedQuery) return 8;
    if (normalizedName === normalizedQuery || normalizedName === normalizedReversed) return 9;
    if (normalizedName.startsWith(normalizedQuery) || normalizedName.startsWith(normalizedReversed)) return 10;
    if (normalizedName.includes(normalizedQuery) || normalizedName.includes(normalizedReversed)) return 11;

    return null;
}

async function findPlayers(query) {
    const queryText = String(query).trim();
    const players = await loadPlayerIndex();
    return players
        .map(player => ({ player, matchPriority: playerMatchPriority(player, queryText) }))
        .filter(result => result.matchPriority !== null)
        .sort((first, second) =>
            first.matchPriority - second.matchPriority ||
            String(first.player["Hráč"]).localeCompare(String(second.player["Hráč"]), "cs", {
                sensitivity: "variant"
            })
        )
        .map(result => result.player);
}

function createShowMoreButton(remaining, batchSize, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button show-more-results";
    button.textContent = `Zobrazit další (${Math.min(batchSize, remaining)})`;
    button.addEventListener("click", onClick);
    return button;
}

function createPaginatedResultList(
    container,
    renderItem,
    batchSize = SEARCH_RESULTS_PER_PAGE
) {
    let items = [];
    let visibleCount = 0;

    const render = () => {
        container.replaceChildren();
        if (items.length === 0) return;

        const list = document.createElement("div");
        list.className = "search-results-list";
        items.slice(0, visibleCount).forEach(item => list.appendChild(renderItem(item)));
        container.appendChild(list);

        if (visibleCount < items.length) {
            const remaining = items.length - visibleCount;
            container.appendChild(createShowMoreButton(remaining, batchSize, () => {
                visibleCount = Math.min(visibleCount + batchSize, items.length);
                render();
            }));
        }
    };

    return {
        show(newItems) {
            items = newItems;
            visibleCount = Math.min(batchSize, items.length);
            render();
        },
        clear() {
            items = [];
            visibleCount = 0;
            container.replaceChildren();
        }
    };
}

