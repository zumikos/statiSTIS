const teamSearchView = document.getElementById("team-search-view");
const teamDetailView = document.getElementById("team-detail-view");
const teamSearchStatus = document.getElementById("team-search-status");
const selectedSeason = getSelectedSeason();
const selectedAssociation = getSelectedAssociation();

let teamsPromise;
let teamCountsPromise;
let teamHistoryBySeason;
let teamHistoryTeam;
let selectedTeamChart = "players";

function renderTeamHistoryGraph() {
    const container = document.getElementById("team-count-chart");
    if (!teamHistoryBySeason) return;
    const metrics = {
        players: {
            value: team => team.players,
            title: "Počet hráčů",
            format: item => `Počet hráčů: ${formatThousands(item.value)}`,
            aria: item => `${formatSeason(item.x)}: ${formatThousands(item.value)} hráčů`,
            isRank: false
        },
        rating: {
            value: team => team.rating,
            title: "STR",
            format: item => `STR ${formatThousands(item.value)}`,
            aria: item => `${formatSeason(item.x)}: STR ${formatThousands(item.value)}`,
            isRank: false
        },
        rank: {
            value: team => team.rank,
            title: "Pořadí v ČR",
            format: item => `Pořadí v ČR: ${formatRank(item.value)}`,
            aria: item => `${formatSeason(item.x)}: pořadí ${formatRank(item.value)}`,
            isRank: true
        }
    };
    const metric = metrics[selectedTeamChart];
    const data = SEASONS.flatMap(season => {
        const team = teamHistoryBySeason.get(season)?.get(teamHistoryTeam);
        return team ? [{ x: season, value: metric.value(team) }] : [];
    });
    if (!data.length) {
        container.textContent = "Pro tento oddíl nejsou dostupná historická data.";
        return;
    }
    const { minValue, maxValue, yTicks } = chartBounds(
        data.map(item => item.value), metric.isRank
    );
    renderInteractiveLineChart({
        container,
        data,
        xValues: SEASONS,
        width: 1000,
        height: 420,
        margin: { top: 25, right: 25, bottom: 90, left: 70 },
        minValue,
        maxValue,
        yTicks,
        ariaLabel: `Vývoj ${metric.title.toLocaleLowerCase("cs")} oddílu ${teamHistoryTeam}`,
        xLabel: formatSeason,
        xTitle: "Sezóna",
        yTitle: metric.title,
        formatYLabel: value => metric.isRank ? formatRank(value) : formatThousands(Math.round(value)),
        formatTooltip: metric.format,
        formatPointAria: metric.aria,
        tooltipWidth: 145,
        reverseY: metric.isRank
    });
}

function renderTeamHistory(teamName) {
    const container = document.getElementById("team-count-chart");
    const summary = document.getElementById("team-career-summary");
    teamHistoryTeam = teamName;
    container.textContent = "Načítám historii oddílu…";
    summary.textContent = "Načítám souhrnné statistiky…";
    if (!teamCountsPromise) teamCountsPromise = loadCsv("csv/team_counts.csv");

    teamCountsPromise.then(rows => {
        teamHistoryBySeason = buildTeamSeasonRanks(rows);
        const history = [...teamHistoryBySeason.values()]
            .map(teams => teams.get(teamName)).filter(Boolean);
        if (!history.length) {
            summary.textContent = "Pro tento oddíl nejsou dostupné historické statistiky.";
            container.textContent = "Pro tento oddíl nejsou dostupná historická data.";
            return;
        }
        summary.textContent =
            `Nejlepší pořadí v ČR: ${formatRank(Math.min(...history.map(team => team.bestPlayerRank)))}, ` +
            `Maximální STR: ${formatThousands(Math.max(...history.map(team => team.maxRating)))}, ` +
            `Nejvíce hráčů: ${formatThousands(Math.max(...history.map(team => team.players)))}`;
        renderTeamHistoryGraph();
    }).catch(() => {
        container.textContent = "Historii oddílu se nepodařilo načíst.";
        summary.textContent = "Historické statistiky oddílu se nepodařilo načíst.";
    });
}

document.getElementById("team-history-selection").addEventListener("click", event => {
    const button = event.target.closest("[data-team-chart]");
    if (!button) return;
    selectedTeamChart = button.dataset.teamChart;
    document.querySelectorAll("#team-history-selection .sex-button").forEach(option => {
        const selected = option === button;
        option.classList.toggle("is-active", selected);
        option.setAttribute("aria-pressed", String(selected));
    });
    renderTeamHistoryGraph();
});

function loadTeams() {
    if (!teamsPromise) {
        teamsPromise = loadCsv(`csv/ranking_${selectedSeason - 1}_${selectedSeason}.csv`).then(rows => {
            const teams = new Map();
            rows.filter(row => row.ID !== undefined).forEach(row => {
                const name = formatTeamName(row["Oddíl"]);
                if (!teams.has(name)) {
                    teams.set(name, {
                        name,
                        playerCount: 0,
                        associations: new Set(),
                        ratings: []
                    });
                }
                const team = teams.get(name);
                team.playerCount += 1;
                if (Number.isFinite(Number(row.STR))) team.ratings.push(Number(row.STR));
                const association = formatAssociationName(row["Kraj"]);
                if (association) team.associations.add(association);
            });
            const rankedTeams = [...teams.values()]
                .filter(team => !selectedAssociation.name || team.associations.has(selectedAssociation.name))
                .map(team => {
                    const bestRatings = team.ratings.sort((first, second) => second - first).slice(0, 4);
                    return {
                        name: team.name,
                        playerCount: team.playerCount,
                        association: [...team.associations]
                            .sort((first, second) => first.localeCompare(second, "cs"))
                            .join(", "),
                        ratingAverage: Math.round(
                            bestRatings.reduce((sum, rating) => sum + rating, 0) / bestRatings.length
                        )
                    };
                }).sort((first, second) =>
                    second.ratingAverage - first.ratingAverage ||
                    first.name.localeCompare(second.name, "cs")
                );

            let previousTeam;
            return rankedTeams.map((team, index) => {
                const sameScore = previousTeam?.ratingAverage === team.ratingAverage;
                const rank = sameScore ? previousTeam.rank : index + 1;
                previousTeam = { ...team, rank };
                return { ...team, rank };
            });
        });
    }
    return teamsPromise;
}

function teamNameMatchesSearch(name, query) {
    const teamName = normalizeText(name);
    const enteredQuery = normalizeText(query);
    const queryHasDiacritics = normalizeText(enteredQuery, true) !== enteredQuery;

    if (teamName.includes(enteredQuery)) return true;
    if (queryHasDiacritics) return false;

    const normalizedName = normalizeText(teamName, true);
    const normalizedQuery = normalizeText(enteredQuery, true);
    return normalizedName.includes(normalizedQuery);
}

async function renderTeamOverview() {
    teamSearchStatus.hidden = false;
    teamSearchStatus.textContent = "Načítám žebříček oddílů…";
    try {
        const teams = await loadTeams();
        const pageLength = createPageLengthControl(TABLE_PAGE_LENGTHS[0]);
        const teamSearch = createPlayerTableSearch("Hledat oddíl");
        setupSeasonSelect(
            SEASONS,
            selectedSeason,
            "oddily.html",
            "team-overview-season",
            formatRankingDate
        );
        setupAssociationSelection(selectedAssociation, "oddily.html", selectedSeason);
        const teamRankingTable = new DataTable("#team-ranking-overview", {
            data: teams,
            columns: [
                { data: "rank", title: "#", width: "1%" },
                {
                    data: "name",
                    title: "Oddíl",
                    width: "18rem",
                    render: (name, type) => type === "display"
                        ? createTeamProfileLink(name, {
                            sezona: selectedSeason,
                            ...(selectedAssociation.value === "all" ? {} : { svaz: selectedAssociation.value })
                        })
                        : name
                },
                { data: "association", title: "Svaz", width: "8rem" },
                { data: "playerCount", title: "Hráčů", width: "1%", render: renderThousands },
                { data: "ratingAverage", title: "STR", width: "1%", render: renderThousands }
            ],
            pageLength: TABLE_PAGE_LENGTHS[0],
            order: [[0, "asc"]],
            scrollX: true,
            layout: createTableLayout(teamSearch.control, pageLength.control),
            columnDefs: [
                { targets: "_all", className: "dt-head-center" },
                { targets: [0, 2, 3, 4], className: "dt-body-center nowrap-column" },
                { targets: 1, className: "wrap-column" }
            ],
            language: TABLE_LANGUAGE
        });
        pageLength.connect(teamRankingTable);
        teamSearch.input.addEventListener("input", () => {
            const query = teamSearch.input.value;
            teamRankingTable.column(1).search((_searchText, team) =>
                teamNameMatchesSearch(team.name, query)
            ).draw();
        });
        teamSearchStatus.hidden = true;
    } catch (error) {
        teamSearchStatus.hidden = false;
        teamSearchStatus.textContent = "Žebříček oddílů se nepodařilo načíst. Zkuste stránku obnovit.";
    }
}

function showTeamDetail(teamName) {
    teamSearchView.hidden = true;
    teamDetailView.hidden = false;
    document.getElementById("team-name").textContent = teamName;
    document.getElementById("team-compare-link").href =
        `porovnat-oddily.html?oddil1=${encodeURIComponent(formatTeamName(teamName))}`;
    setupSeasonSelect(
        SEASONS,
        selectedSeason,
        "oddily.html",
        "team-detail-season",
        formatRankingDate
    );
    document.getElementById("team-back-link").href = "hledat-oddil.html";
    document.title = `${SITE_NAME} – ${teamName}`;
    renderTeamHistory(teamName);
    const teamInfo = document.getElementById("team-info");
    loadTeams()
        .then(teams => {
            const team = teams.find(item => item.name === teamName);
            teamInfo.textContent = team
                ? `Svaz: ${team.association || "—"}, ` +
                    `Počet hráčů: ${formatThousands(team.playerCount)}, ` +
                    `STR: ${formatThousands(team.ratingAverage)}`
                : "Informace o oddílu nejsou pro vybrané datum dostupné.";
        })
        .catch(() => {
            teamInfo.textContent = "Informace o oddílu se nepodařilo načíst.";
        });
    const selectedSex = getSelectedSex();
    setupSexSelection(selectedSex, "oddily.html", selectedSeason, {
        oddil: teamName,
        ...(selectedAssociation.value === "all" ? {} : { svaz: selectedAssociation.value })
    });

    const columns = [
        { data: "Pořadí", title: "#", width: "1%" },
        { data: "ID", title: "ID", width: "1%" },
        { data: "Hráč", title: "Hráč", width: "12rem" },
        { data: "Rok narození", title: "Rok narození", width: "1%" },
        { data: "Kategorie", title: "Kategorie", width: "1%" },
        { data: "Pohlaví", title: "Pohlaví", width: "1%" },
        { data: "STR", title: "STR", width: "1%", render: renderThousands }
    ];

    createStatisticsTable({
        tableId: "team-ranking",
        csvFile: `csv/ranking_${selectedSeason - 1}_${selectedSeason}.csv`,
        columns,
        rowFilter: row =>
            formatTeamName(row["Oddíl"]) === teamName &&
            (selectedSex === "all" || row["Pohlaví"] === selectedSex),
        rankField: "STR",
        showPageLength: false,
        categorySeason: selectedSeason,
        order: [[0, "asc"]],
        columnDefs: [
            { targets: "_all", className: "dt-head-center" },
            { targets: [3, 4, 5], className: "dt-body-center" },
            { targets: 2, className: "wrap-column" },
            { targets: [0, 1, 3, 4, 5, 6], className: "nowrap-column" }
        ]
    });
}

const requestedTeam = new URLSearchParams(window.location.search).get("oddil");
if (requestedTeam) {
    showTeamDetail(requestedTeam);
} else {
    renderTeamOverview();
}
