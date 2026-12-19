const TEAM_COMPARISON_COLORS = ["#1976d2", "#e76f00"];
const selectedTeams = [null, null];
const teamPickerElements = [...document.querySelectorAll(".comparison-picker")];
let teamComparisonPromise;
let teamComparisonHistory;
let teamComparisonDirectory;

function loadTeamComparisonData() {
    if (!teamComparisonPromise) {
        teamComparisonPromise = loadCsv("csv/team_counts.csv").then(rows => {
            teamComparisonHistory = buildTeamSeasonRanks(rows);
            const latestTeams = new Map();
            [...teamComparisonHistory.keys()].sort((first, second) => second - first)
                .forEach(season => teamComparisonHistory.get(season).forEach(team => {
                    if (!latestTeams.has(team.name)) latestTeams.set(team.name, { ...team, season });
                }));
            teamComparisonDirectory = [...latestTeams.values()]
                .sort((first, second) => first.name.localeCompare(second.name, "cs"));
            return teamComparisonDirectory;
        });
    }
    return teamComparisonPromise;
}

function comparisonTeamResultButton(team, slot) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-result comparison-result";
    const name = document.createElement("strong");
    name.textContent = team.name;
    const details = document.createElement("span");
    details.textContent = `Poslední data: ${formatSeason(team.season)} · Počet hráčů: ${formatThousands(team.players)}`;
    button.append(name, details);
    button.addEventListener("click", () => selectComparisonTeam(slot, team.name));
    return button;
}

const teamComparisonResults = teamPickerElements.map((picker, slot) =>
    createPaginatedResultList(
        picker.querySelector(".comparison-results"),
        team => comparisonTeamResultButton(team, slot)
    )
);

async function searchComparisonTeams(slot, query) {
    const picker = teamPickerElements[slot];
    const status = picker.querySelector(".comparison-status");
    teamComparisonResults[slot].clear();
    if (normalizeText(query, true).length < 2) {
        status.textContent = "Zadejte alespoň dva znaky.";
        return;
    }

    status.textContent = "Načítám oddíly…";
    try {
        const teams = await loadTeamComparisonData();
        const matches = teams.filter(team => teamSearchMatches(team.name, query.trim()));
        if (!matches.length) {
            status.textContent = "Žádný oddíl nebyl nalezen.";
            return;
        }
        status.textContent = `Nalezeno oddílů: ${matches.length}`;
        teamComparisonResults[slot].show(matches);
    } catch {
        status.textContent = "Seznam oddílů se nepodařilo načíst. Zkuste stránku obnovit.";
    }
}

function updateTeamComparisonUrl() {
    const parameters = new URLSearchParams();
    selectedTeams.forEach((team, index) => {
        if (team) parameters.set(`oddil${index + 1}`, team);
    });
    const query = parameters.toString();
    history.replaceState(null, "", `porovnat-oddily.html${query ? `?${query}` : ""}`);
}

async function selectComparisonTeam(slot, teamName, updateUrl = true) {
    const status = teamPickerElements[slot].querySelector(".comparison-status");
    const otherTeam = selectedTeams[slot === 0 ? 1 : 0];
    if (teamName === otherTeam) {
        status.textContent = "Vyberte dva různé oddíly.";
        return;
    }

    const teams = await loadTeamComparisonData();
    const team = teams.find(item => item.name === teamName);
    if (!team) {
        status.textContent = "Oddíl nebyl nalezen. Vyhledejte ho znovu.";
        return;
    }
    selectedTeams[slot] = teamName;
    const picker = teamPickerElements[slot];
    picker.querySelector(".comparison-search").hidden = true;
    teamComparisonResults[slot].clear();
    status.textContent = "";

    const selected = picker.querySelector(".comparison-selected");
    selected.hidden = false;
    selected.replaceChildren();
    const text = document.createElement("div");
    const name = document.createElement("strong");
    name.appendChild(createTeamProfileLink(team.name, { sezona: team.season }));
    const details = document.createElement("span");
    details.textContent = `Poslední data: ${formatSeason(team.season)} · Počet hráčů: ${formatThousands(team.players)}`;
    text.append(name, details);
    const changeButton = document.createElement("button");
    changeButton.type = "button";
    changeButton.className = "button";
    changeButton.textContent = "Změnit";
    changeButton.addEventListener("click", () => clearComparisonTeam(slot));
    selected.append(text, changeButton);

    if (updateUrl) updateTeamComparisonUrl();
    renderTeamComparison();
}

function clearComparisonTeam(slot) {
    selectedTeams[slot] = null;
    const picker = teamPickerElements[slot];
    picker.querySelector(".comparison-search").hidden = false;
    picker.querySelector(".comparison-selected").hidden = true;
    picker.querySelector(".comparison-status").textContent = "";
    const input = picker.querySelector("input");
    input.value = "";
    input.focus();
    updateTeamComparisonUrl();
    renderTeamComparison();
}

function addTeamComparisonLegend(svg, series, width, height, margin, xScale, yScale) {
    const legendWidth = 290;
    const legendHeight = 62;
    const inset = 12;
    const candidates = [
        { x: width - margin.right - legendWidth - inset, y: margin.top + inset },
        { x: margin.left + inset, y: margin.top + inset },
        { x: width - margin.right - legendWidth - inset, y: height - margin.bottom - legendHeight - inset },
        { x: margin.left + inset, y: height - margin.bottom - legendHeight - inset }
    ];
    const plottedPoints = series.flatMap(item => item.data)
        .filter(point => hasChartValue(point.value))
        .map(point => ({ x: xScale(point.x), y: yScale(point.value) }));
    const penalty = candidate => plottedPoints.filter(point =>
        point.x >= candidate.x - 15 && point.x <= candidate.x + legendWidth + 15 &&
        point.y >= candidate.y - 15 && point.y <= candidate.y + legendHeight + 15
    ).length;
    const position = candidates.reduce((best, candidate) =>
        penalty(candidate) < penalty(best) ? candidate : best
    );

    svg.appendChild(createSvgElement("rect", {
        x: position.x, y: position.y, width: legendWidth, height: legendHeight,
        rx: 6, class: "comparison-legend-background"
    }));
    series.forEach((item, index) => {
        const itemY = position.y + 19 + index * 25;
        svg.appendChild(createSvgElement("line", {
            x1: position.x + 12, y1: itemY, x2: position.x + 42, y2: itemY,
            stroke: item.color, class: "comparison-legend-line"
        }));
        svg.appendChild(createSvgElement("circle", {
            cx: position.x + 27, cy: itemY, r: 5, fill: "var(--surface)",
            stroke: item.color, class: "comparison-legend-point"
        }));
        const label = createSvgElement("text", {
            x: position.x + 52, y: itemY + 5, class: "chart-axis-label comparison-legend-label"
        });
        label.textContent = item.name.length > 30 ? `${item.name.slice(0, 29)}…` : item.name;
        svg.appendChild(label);
    });
}

function renderTeamComparisonChart({ containerId, metric, title, isRank = false }) {
    const container = document.getElementById(containerId);
    const series = selectedTeams.map((name, index) => ({
        name,
        color: TEAM_COMPARISON_COLORS[index],
        data: SEASONS.map(season => ({
            x: season,
            value: teamComparisonHistory.get(season)?.get(name)?.[metric]
        }))
    }));
    const values = series.flatMap(item => item.data)
        .filter(point => hasChartValue(point.value))
        .map(point => Number(point.value));
    container.replaceChildren();
    if (!values.length) {
        container.textContent = "Pro vybrané oddíly nejsou dostupná historická data.";
        return;
    }

    const width = 1000;
    const height = 480;
    const margin = { top: 25, right: 25, bottom: 110, left: 80 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const { minValue, maxValue, yTicks } = chartBounds(values, isRank);
    const x = season => margin.left +
        ((season - SEASONS[0]) / (SEASONS[SEASONS.length - 1] - SEASONS[0])) * plotWidth;
    const y = value => margin.top + (isRank
        ? (Number(value) - minValue) / (maxValue - minValue)
        : (maxValue - Number(value)) / (maxValue - minValue)) * plotHeight;
    const formatValue = value => isRank ? formatRank(Math.round(value)) : formatThousands(Math.round(value));
    const svg = createSvgElement("svg", {
        viewBox: `0 0 ${width} ${height}`,
        role: "group",
        "aria-label": `${title}: porovnání oddílů ${series.map(item => item.name).join(" a ")}`
    });

    yTicks.forEach(value => {
        const lineY = y(value);
        svg.appendChild(createSvgElement("line", {
            x1: margin.left, y1: lineY, x2: width - margin.right, y2: lineY,
            class: "chart-grid-line"
        }));
        const label = createSvgElement("text", {
            x: margin.left - 10, y: lineY + 5, "text-anchor": "end", class: "chart-axis-label"
        });
        label.textContent = formatValue(value);
        svg.appendChild(label);
    });
    SEASONS.forEach(season => {
        const lineX = x(season);
        svg.appendChild(createSvgElement("line", {
            x1: lineX, y1: margin.top, x2: lineX, y2: height - margin.bottom,
            class: "chart-grid-line"
        }));
        addRotatedXLabel(svg, lineX, height - margin.bottom + 24, formatSeason(season), 10);
    });

    const pointsBySeason = new Map();
    series.forEach(item => {
        let segment = [];
        const drawSegment = () => {
            if (segment.length > 1) {
                svg.appendChild(createSvgElement("polyline", {
                    points: segment.map(point => `${x(point.x)},${y(point.value)}`).join(" "),
                    class: "comparison-chart-line", stroke: item.color
                }));
            }
            segment = [];
        };
        item.data.forEach(point => {
            if (!hasChartValue(point.value)) {
                drawSegment();
                return;
            }
            segment.push(point);
            const circle = createSvgElement("circle", {
                cx: x(point.x), cy: y(point.value), r: 6,
                class: "comparison-chart-point", stroke: item.color,
                style: `--series-color:${item.color}`, role: "img", tabindex: 0,
                "aria-label": `${item.name}, ${formatSeason(point.x)}: ${title} ${formatValue(point.value)}`
            });
            svg.appendChild(circle);
            if (!pointsBySeason.has(point.x)) pointsBySeason.set(point.x, []);
            pointsBySeason.get(point.x).push({ circle, point, item });
        });
        drawSegment();
    });

    const tooltipWidth = 340;
    const tooltip = createSvgElement("g", { class: "chart-value-tooltip comparison-tooltip" });
    const background = createSvgElement("rect", { width: tooltipWidth, rx: 6 });
    const text = createSvgElement("text", { x: 12, "text-anchor": "start" });
    tooltip.append(background, text);
    const spacing = plotWidth / Math.max(1, SEASONS.length - 1);
    pointsBySeason.forEach((items, season) => {
        const center = x(season);
        const show = () => {
            const lines = [formatSeason(season), ...items.map(({ point, item }) =>
                `${item.name.length > 27 ? `${item.name.slice(0, 26)}…` : item.name}: ${formatValue(point.value)}`
            )];
            const tooltipHeight = 12 + lines.length * 18;
            const tooltipX = Math.min(Math.max(center - tooltipWidth / 2, 0), width - tooltipWidth);
            tooltip.setAttribute("transform", `translate(${tooltipX} ${margin.top + 8})`);
            background.setAttribute("height", tooltipHeight);
            text.replaceChildren();
            lines.forEach((line, index) => {
                const tspan = createSvgElement("tspan", { x: 12, y: 20 + index * 18 });
                tspan.textContent = line;
                text.appendChild(tspan);
            });
            items.forEach(({ circle }) => circle.classList.add("is-active"));
            tooltip.classList.add("is-visible");
        };
        const hide = () => {
            items.forEach(({ circle }) => circle.classList.remove("is-active"));
            tooltip.classList.remove("is-visible");
        };
        const left = Math.max(margin.left, center - spacing / 2);
        const right = Math.min(width - margin.right, center + spacing / 2);
        const hoverColumn = createSvgElement("rect", {
            x: left, y: margin.top, width: right - left, height: plotHeight,
            class: "chart-hover-column", "aria-hidden": "true"
        });
        items.forEach(({ circle }) => bindHoverEvents(circle, show, hide));
        bindHoverEvents(hoverColumn, show, hide);
        svg.appendChild(hoverColumn);
    });
    addTeamComparisonLegend(svg, series, width, height, margin, x, y);
    svg.appendChild(tooltip);
    addChartAxisTitle(svg, "Sezóna", {
        x: margin.left + plotWidth / 2, y: height - 8, "text-anchor": "middle"
    });
    addChartAxisTitle(svg, title, {
        x: 18, y: margin.top + plotHeight / 2, "text-anchor": "middle",
        transform: `rotate(-90 18 ${margin.top + plotHeight / 2})`
    });
    container.appendChild(svg);
}

function renderTeamComparison() {
    const charts = document.getElementById("team-comparison-charts");
    if (selectedTeams.some(team => !team)) {
        charts.hidden = true;
        return;
    }
    charts.hidden = false;
    renderTeamComparisonChart({
        containerId: "team-comparison-players-chart", metric: "players", title: "Počet hráčů"
    });
    renderTeamComparisonChart({
        containerId: "team-comparison-rating-chart", metric: "rating", title: "STR"
    });
    renderTeamComparisonChart({
        containerId: "team-comparison-rank-chart", metric: "rank", title: "Pořadí", isRank: true
    });
}

teamPickerElements.forEach((picker, slot) => {
    picker.querySelector("form").addEventListener("submit", event => {
        event.preventDefault();
        searchComparisonTeams(slot, picker.querySelector("input").value);
    });
});

async function restoreTeamComparisonFromUrl() {
    const parameters = new URLSearchParams(window.location.search);
    const names = [parameters.get("oddil1"), parameters.get("oddil2")];
    if (!names.some(Boolean)) return;
    try {
        await loadTeamComparisonData();
        for (const [slot, name] of names.entries()) {
            if (name) await selectComparisonTeam(slot, name, false);
        }
        updateTeamComparisonUrl();
    } catch {
        names.forEach((name, slot) => {
            if (name) teamPickerElements[slot].querySelector(".comparison-status").textContent =
                "Vybrané oddíly se nepodařilo načíst.";
        });
    }
}

restoreTeamComparisonFromUrl();
