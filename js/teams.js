const teamSearchView = document.getElementById("team-search-view");
const teamDetailView = document.getElementById("team-detail-view");
const teamSearchStatus = document.getElementById("team-search-status");
const selectedSeason = getSelectedSeason();
const selectedAssociation = getSelectedAssociation();

let teamsPromise;
let teamCountsPromise;

function renderTeamCountChart(teamName) {
    const container = document.getElementById("team-count-chart");
    container.textContent = "Načítám vývoj počtu hráčů…";
    if (!teamCountsPromise) teamCountsPromise = loadCsv("csv/team_counts.csv");

    teamCountsPromise.then(rows => {
        const counts = new Map();
        rows.forEach(row => {
            if (formatTeamName(row["Oddíl"]) !== teamName) return;
            const season = Number(row["Sezóna"]);
            const count = Number(row["Počet hráčů"]);
            if (Number.isFinite(season) && Number.isFinite(count)) {
                counts.set(season, (counts.get(season) || 0) + count);
            }
        });
        const data = SEASONS.flatMap(season => counts.has(season)
            ? [{ x: season, value: counts.get(season) }]
            : []);
        if (!data.length) {
            container.textContent = "Pro tento oddíl nejsou dostupné historické počty hráčů.";
            return;
        }
        const { minValue, maxValue, yTicks } = chartBounds(data.map(item => item.value));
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
            ariaLabel: `Vývoj počtu hráčů oddílu ${teamName}`,
            xLabel: formatSeason,
            xTitle: "Sezóna",
            yTitle: "Počet hráčů",
            formatYLabel: value => formatThousands(Math.round(value)),
            formatTooltip: item => `Počet hráčů: ${formatThousands(item.value)}`,
            formatPointAria: item => `${formatSeason(item.x)}: ${formatThousands(item.value)} hráčů`,
            tooltipWidth: 145
        });
    }).catch(() => {
        container.textContent = "Vývoj počtu hráčů oddílu se nepodařilo načíst.";
    });
}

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
    setupSeasonSelect(
        SEASONS,
        selectedSeason,
        "oddily.html",
        "team-detail-season",
        formatRankingDate
    );
    const backParameters = new URLSearchParams({ sezona: selectedSeason });
    if (selectedAssociation.value !== "all") backParameters.set("svaz", selectedAssociation.value);
    document.getElementById("team-back-link").href = `oddily.html?${backParameters}`;
    document.title = `${SITE_NAME} – ${teamName}`;
    renderTeamCountChart(teamName);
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
