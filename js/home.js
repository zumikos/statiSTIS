function formatTopTableValue(row, column) {
    const value = row[column];
    if (column === "Hráč") return formatPlayerName(value);
    if (column === "Oddíl") return formatTeamName(value);
    if (column === "STR změna") return formatRatingChange(value);
    if (column === "STR") return formatThousands(value);
    return value;
}

function renderTopTable(rows, tableId, columnsToShow, maxRows = 10) {
    const data = rows.filter(row => row.ID !== undefined).slice(0, maxRows);
                
    if (data.length === 0) {
        showTableError(tableId, "Pro tuto sezónu nejsou dostupná žádná data.");
        return;
    }

    const table = document.getElementById(tableId);

    const thead = document.createElement("thead");
    const tbody = document.createElement("tbody");

    const headerRow = document.createElement("tr");

    columnsToShow.forEach(column => {
        const th = document.createElement("th");
        th.textContent = column.label;
        headerRow.appendChild(th);
    });

    thead.appendChild(headerRow);

    data.forEach(row => {
        const tr = document.createElement("tr");

        columnsToShow.forEach(column => {
            const td = document.createElement("td");
            const content = document.createElement("span");
            content.className = "compact-cell-content";
            const value = formatTopTableValue(row, column.key);
            if (column.key === "Hráč") {
                const link = createPlayerProfileLink(row.ID, value);
                link.title = value;
                content.appendChild(link);
            } else if (column.key === "Oddíl") {
                const link = createTeamProfileLink(value);
                link.title = value;
                content.appendChild(link);
            } else {
                content.textContent = value;
            }
            td.appendChild(content);
            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });

    table.append(thead, tbody);
}

const PLAYER_COUNT_AXES = {
    all: { column: "Všichni", label: "všichni" },
    M: { column: "Muži", label: "muži" },
    Z: { column: "Ženy", label: "ženy" }
};

const MEDIAN_AGE_AXES = {
    all: { column: "Medián věku všichni", label: "všichni" },
    M: { column: "Medián věku muži", label: "muži" },
    Z: { column: "Medián věku ženy", label: "ženy" }
};

function fourRowAxis(values, { fromZero = false, evenMaximum = false } = {}) {
    const minimum = fromZero ? 0 : Math.min(...values);
    const maximum = Math.max(...values);
    const roughStep = ((maximum - minimum) || Math.max(Math.abs(maximum) / 10, 1)) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(Math.max(roughStep, 1)));
    for (let factor = Math.ceil(roughStep / magnitude); ; factor += 1) {
        const step = factor * magnitude;
        let minValue = fromZero ? 0 : Math.floor(minimum / magnitude) * magnitude;
        let maxValue = minValue + 4 * step;
        if (evenMaximum && maxValue % 2 !== 0) {
            minValue -= 1;
            maxValue -= 1;
        }
        if (maxValue < maximum) continue;
        return {
            minValue,
            maxValue,
            ticks: Array.from({ length: 5 }, (_, index) => minValue + index * step)
        };
    }
}

function createHomeChart(containerId, width, height, label) {
    const container = document.getElementById(containerId);
    container.replaceChildren();
    const svg = createSvgElement("svg", {
        viewBox: `0 0 ${width} ${height}`,
        role: "group",
        "aria-label": label
    });
    return { container, svg };
}

function addHomeAxisTitle(svg, title, x, y, vertical = false) {
    const attributes = { x, y, "text-anchor": "middle", class: "chart-axis-label" };
    if (vertical) attributes.transform = `rotate(-90 ${x} ${y})`;
    const label = createSvgElement("text", attributes);
    label.textContent = title;
    svg.appendChild(label);
}

function createHomeTooltip(width, lines) {
    const tooltip = createSvgElement("g", { class: "chart-value-tooltip" });
    const height = lines * 18 + 12;
    const background = createSvgElement("rect", { width, height, rx: 6 });
    const texts = Array.from({ length: lines }, (_, index) =>
        createSvgElement("text", { x: 10, y: 19 + index * 20 })
    );
    tooltip.append(background, ...texts);
    return { tooltip, texts, height };
}

function renderPlayerCountChart(rows, selectedSex) {
    const axis = PLAYER_COUNT_AXES[selectedSex];
    const data = rows.map(row => ({
        x: row["Sezóna"],
        value: row[axis.column]
    }));
    const { minValue, maxValue, ticks } = fourRowAxis(data.map(item => Number(item.value)));
    renderInteractiveLineChart({
        container: document.getElementById("home-player-count"),
        data,
        xValues: SEASONS,
        width: 650,
        height: 420,
        margin: { top: 25, right: 20, bottom: 95, left: 75 },
        minValue,
        maxValue,
        yTicks: ticks,
        ariaLabel: `Vývoj počtu hráčů: ${axis.label}`,
        xLabel: year => `${formatSeason(year)}${year === 2021 ? "⁺" : year === DEFAULT_SEASON ? "*" : ""}`,
        xLabelOffset: 16,
        xTitle: "Sezóna",
        yTitle: "Počet hráčů",
        yTitleX: 12,
        tooltipWidth: 118,
        formatTooltip: item => formatThousands(item.value),
        formatPointAria: item =>
            `${formatSeason(item.x)}: ${formatThousands(item.value)} hráčů`
    });
}

function renderMedianAgeChart(rows, selectedSex) {
    const axis = MEDIAN_AGE_AXES[selectedSex];
    const data = rows.map(row => ({
        x: row["Sezóna"],
        value: row[axis.column]
    })).filter(item => Number.isFinite(Number(item.value)));

    if (data.length === 0) {
        document.getElementById("home-median-age").textContent = "Graf se nepodařilo načíst.";
        return;
    }

    const { minValue, maxValue, ticks } = fourRowAxis(
        data.map(item => Number(item.value)), { evenMaximum: true }
    );

    renderInteractiveLineChart({
        container: document.getElementById("home-median-age"),
        data,
        xValues: SEASONS,
        width: 650,
        height: 420,
        margin: { top: 25, right: 20, bottom: 95, left: 75 },
        minValue,
        maxValue,
        yTicks: ticks,
        ariaLabel: `Vývoj mediánu věku podle roku narození: ${axis.label}`,
        xLabel: year => formatSeason(year),
        xLabelOffset: 16,
        xTitle: "Sezóna",
        yTitle: "Medián věku",
        tooltipWidth: 180,
        formatTooltip: item => `Medián: ${Math.round(item.value)} let`,
        formatPointAria: item =>
            `${formatSeason(item.x)}: medián věku ${Math.round(item.value)} let`
    });
}

function associationStatistics(data) {
    const ratingsByAssociation = new Map();

    data.forEach(row => {
        const association = formatAssociationName(row["Kraj"]);
        const rating = Number(row["STR"]);
        if (!association || !Number.isFinite(rating)) return;
        if (!ratingsByAssociation.has(association)) ratingsByAssociation.set(association, []);
        ratingsByAssociation.get(association).push(rating);
    });

    return [...ratingsByAssociation].map(([association, ratings]) => {
        ratings.sort((first, second) => first - second);
        const middle = Math.floor(ratings.length / 2);
        const median = ratings.length % 2
            ? ratings[middle]
            : (ratings[middle - 1] + ratings[middle]) / 2;
        return { association, count: ratings.length, median };
    });
}

function renderAssociationBarChart(containerId, data, valueKey, yTitle) {
    const width = 760;
    const height = 520;
    const { container, svg } = createHomeChart(containerId, width, height, yTitle);

    const sortedData = [...data].sort((first, second) =>
        second[valueKey] - first[valueKey] ||
        first.association.localeCompare(second.association, "cs")
    );
    if (sortedData.length === 0) {
        container.textContent = "Graf neobsahuje žádná data.";
        return;
    }

    const margin = { top: 24, right: 18, bottom: 175, left: 76 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const { maxValue: yMaximum, ticks: yTicks } = fourRowAxis(
        sortedData.map(item => item[valueKey]), { fromZero: true }
    );
    const yMinimum = 0;
    const y = value => margin.top + plotHeight * (yMaximum - value) / (yMaximum - yMinimum);
    const columnWidth = plotWidth / sortedData.length;
    const barWidth = Math.max(8, columnWidth * 0.68);

    for (const value of yTicks) {
        const lineY = y(value);
        svg.appendChild(createSvgElement("line", {
            x1: margin.left, y1: lineY, x2: width - margin.right, y2: lineY,
            class: "chart-grid-line"
        }));
        const label = createSvgElement("text", {
            x: margin.left - 10, y: lineY + 5, "text-anchor": "end",
            class: "chart-axis-label"
        });
        label.textContent = Math.round(value).toLocaleString("cs-CZ");
        svg.appendChild(label);
    }

    const bars = new Map();
    sortedData.forEach((item, index) => {
        const center = margin.left + columnWidth * (index + 0.5);
        const lineX = margin.left + columnWidth * index;
        svg.appendChild(createSvgElement("line", {
            x1: lineX, y1: margin.top, x2: lineX, y2: height - margin.bottom,
            class: "chart-grid-line"
        }));
        addRotatedXLabel(svg, center, height - margin.bottom + 26, item.association, 12);

        const bar = createSvgElement("rect", {
            x: center - barWidth / 2,
            y: y(item[valueKey]),
            width: barWidth,
            height: height - margin.bottom - y(item[valueKey]),
            class: "chart-histogram-bar"
        });
        svg.appendChild(bar);
        bars.set(item.association, bar);
    });
    svg.appendChild(createSvgElement("line", {
        x1: width - margin.right, y1: margin.top,
        x2: width - margin.right, y2: height - margin.bottom,
        class: "chart-grid-line"
    }));

    const tooltipWidth = 220;
    const { tooltip, texts: [associationText, valueText] } = createHomeTooltip(tooltipWidth, 2);

    sortedData.forEach((item, index) => {
        const left = margin.left + columnWidth * index;
        const center = left + columnWidth / 2;
        const bar = bars.get(item.association);
        const hoverColumn = createSvgElement("rect", {
            x: left, y: margin.top, width: columnWidth, height: plotHeight,
            class: "chart-histogram-hover", role: "img", tabindex: 0,
            "aria-label": `${item.association}: ${Math.round(item[valueKey]).toLocaleString("cs-CZ")}`
        });
        const show = () => {
            const tooltipX = Math.min(Math.max(center - tooltipWidth / 2, 0), width - tooltipWidth);
            tooltip.setAttribute("transform", `translate(${tooltipX} ${margin.top + 8})`);
            associationText.textContent = item.association;
            valueText.textContent = valueKey === "count"
                ? `Počet hráčů: ${item.count.toLocaleString("cs-CZ")}`
                : `Medián STR: ${item.median.toLocaleString("cs-CZ")}`;
            tooltip.classList.add("is-visible");
            bar.classList.add("is-active");
        };
        const hide = () => {
            tooltip.classList.remove("is-visible");
            bar.classList.remove("is-active");
        };
        bindHoverEvents(hoverColumn, show, hide);
        svg.appendChild(hoverColumn);
    });
    svg.appendChild(tooltip);

    addHomeAxisTitle(svg, "Svaz", margin.left + plotWidth / 2, height - 8);
    addHomeAxisTitle(svg, yTitle, 18, margin.top + plotHeight / 2, true);
    container.appendChild(svg);
}

function renderHistogram(data) {
    const width = 650;
    const height = 420;
    const { container, svg } = createHomeChart("home-histogram", width, height, "Rozložení STR");

    const ratings = data.map(row => Number(row.STR)).filter(Number.isFinite);
    const sortedRatings = [...ratings].sort((first, second) => first - second);
    const mean = ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
    const middle = Math.floor(sortedRatings.length / 2);
    const median = sortedRatings.length % 2
        ? sortedRatings[middle]
        : (sortedRatings[middle - 1] + sortedRatings[middle]) / 2;
    const standardDeviation = Math.sqrt(
        ratings.reduce((sum, value) => sum + (value - mean) ** 2, 0) / ratings.length
    );
    const formatStatistic = value => value.toLocaleString("cs-CZ", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    });
    document.getElementById("home-histogram-stats").textContent =
        `medián = ${formatStatistic(median)}; průměr = ${formatStatistic(mean)}; sm. odchylka = ${formatStatistic(standardDeviation)}`;
    const bins = Array.from({ length: 26 }, (_, index) => ({
        start: index === 0 ? 1 : index * 100 + 1,
        end: (index + 1) * 100,
        count: 0
    }));
    ratings.forEach(value => {
        if (value >= 1 && value <= 2600) {
            bins[Math.min(Math.floor((value - 1) / 100), bins.length - 1)].count += 1;
        }
    });

    const margin = { top: 25, right: 20, bottom: 95, left: 75 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const { maxValue: yMax, ticks: yTicks } = fourRowAxis(
        bins.map(item => item.count), { fromZero: true }
    );
    const x = value => margin.left + (value / 2600) * plotWidth;
    const y = value => margin.top + ((yMax - value) / yMax) * plotHeight;

    for (const value of yTicks) {
        const lineY = y(value);
        svg.appendChild(createSvgElement("line", {
            x1: margin.left, y1: lineY, x2: width - margin.right, y2: lineY,
            class: "chart-grid-line"
        }));
        const label = createSvgElement("text", {
            x: margin.left - 10, y: lineY + 5, "text-anchor": "end",
            class: "chart-axis-label"
        });
        label.textContent = value.toLocaleString("cs-CZ");
        svg.appendChild(label);
    }

    for (let value = 0; value <= 2600; value += 200) {
        const lineX = x(value);
        svg.appendChild(createSvgElement("line", {
            x1: lineX, y1: margin.top, x2: lineX, y2: height - margin.bottom,
            class: "chart-grid-line"
        }));
        addRotatedXLabel(svg, lineX, height - margin.bottom + 24, value.toLocaleString("cs-CZ"), 12);
    }

    const bars = new Map();
    bins.forEach(item => {
        const left = x(item.start);
        const right = x(item.end);
        const bar = createSvgElement("rect", {
            x: left + 1,
            y: y(item.count),
            width: Math.max(1, right - left - 2),
            height: height - margin.bottom - y(item.count),
            class: "chart-histogram-bar"
        });
        svg.appendChild(bar);
        bars.set(item.start, bar);
    });

    const totalPlayers = bins.reduce((sum, item) => sum + item.count, 0);
    let cumulativePlayers = 0;
    const cumulativePercentiles = bins.map(item => {
        cumulativePlayers += item.count;
        return totalPlayers ? cumulativePlayers / totalPlayers * 100 : 0;
    });
    const { tooltip, texts: [rangeText, countText, percentileText] } = createHomeTooltip(270, 3);

    bins.forEach((item, index) => {
        const left = x(item.start);
        const right = x(item.end);
        const bar = bars.get(item.start);
        const column = createSvgElement("rect", {
            x: left, y: margin.top, width: right - left, height: plotHeight,
            class: "chart-histogram-hover", role: "img", tabindex: 0,
            "aria-label": `STR ${item.start}–${item.end}: ${item.count.toLocaleString("cs-CZ")} hráčů`
        });
        const show = () => {
            const tooltipX = Math.min(Math.max((left + right) / 2 - 135, 0), width - 270);
            tooltip.setAttribute("transform", `translate(${tooltipX} ${margin.top + 8})`);
            rangeText.textContent = `STR: ${item.start}–${item.end}`;
            const share = totalPlayers ? item.count / totalPlayers * 100 : 0;
            const percentile = cumulativePercentiles[index];
            const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
            countText.textContent = `Počet hráčů: ${item.count.toLocaleString("cs-CZ")} (${share.toLocaleString("cs-CZ", oneDecimal)} %)`;
            percentileText.textContent = `Percentil (do STR ${item.end}): ${percentile.toLocaleString("cs-CZ", oneDecimal)}`;
            tooltip.classList.add("is-visible");
            bar.classList.add("is-active");
        };
        const hide = () => {
            tooltip.classList.remove("is-visible");
            bar.classList.remove("is-active");
        };
        bindHoverEvents(column, show, hide);
        svg.appendChild(column);
    });
    svg.appendChild(tooltip);

    addHomeAxisTitle(svg, "STR", margin.left + plotWidth / 2, height - 8);
    addHomeAxisTitle(svg, "Počet hráčů", 18, margin.top + plotHeight / 2, true);
    container.appendChild(svg);
}

function niceAxisMaximum(maximum, minimumStep = 0) {
    if (maximum <= 0) return minimumStep || 1;
    const magnitude = 10 ** Math.floor(Math.log10(maximum));
    const step = Math.max(minimumStep, magnitude / 5);
    return Math.ceil(maximum / step) * step;
}

function renderBirthYearPyramid(data) {
    const width = 650;
    const height = 420;
    const { container, svg } = createHomeChart(
        "home-birth-year-pyramid", width, height, "Rozložení hráčů podle roku narození a pohlaví"
    );
    const rows = data.filter(row => Number.isFinite(Number(row["Rok narození"])));
    if (rows.length === 0) {
        container.textContent = "Graf neobsahuje žádná data.";
        return;
    }

    const birthYears = rows.map(row => Number(row["Rok narození"]));
    const firstYear = Math.floor(Math.min(...birthYears) / 5) * 5;
    const lastYear = Math.floor(Math.max(...birthYears) / 5) * 5;
    const groups = Array.from({ length: (lastYear - firstYear) / 5 + 1 }, (_, index) => ({
        start: firstYear + index * 5,
        men: 0,
        women: 0
    }));
    rows.forEach(row => {
        const group = groups[Math.floor((Number(row["Rok narození"]) - firstYear) / 5)];
        if (row["Pohlaví"] === "M") group.men += 1;
        if (row["Pohlaví"] === "Z" || row["Pohlaví"] === "Ž") group.women += 1;
    });

    const margin = { top: 24, right: 40, bottom: 65, left: 125 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;
    const center = margin.left + plotWidth / 2;
    const halfWidth = plotWidth / 2;
    const menMaximum = niceAxisMaximum(
        Math.max(...groups.map(group => group.men)),
        500
    );
    const womenMaximum = niceAxisMaximum(
        Math.max(...groups.map(group => group.women)),
        50
    );
    const xMen = value => value / menMaximum * halfWidth;
    const xWomen = value => value / womenMaximum * halfWidth;
    const rowHeight = plotHeight / groups.length;

    [[menMaximum, xMen, -1], [womenMaximum, xWomen, 1]].forEach(([maximum, scale, direction]) => {
        [0, maximum / 2, maximum].forEach(value => {
            const lineX = center + direction * scale(value);
            svg.appendChild(createSvgElement("line", {
                x1: lineX, y1: margin.top, x2: lineX, y2: height - margin.bottom,
                class: "chart-grid-line"
            }));
            if (value > 0) {
                const label = createSvgElement("text", {
                    x: lineX, y: height - margin.bottom + 20, "text-anchor": "middle",
                    class: "chart-axis-label"
                });
                label.textContent = formatThousands(Math.round(value));
                svg.appendChild(label);
            }
        });
    });
    const bars = new Map();
    groups.forEach((group, index) => {
        const top = margin.top + index * rowHeight;
        const middle = top + rowHeight / 2;
        svg.appendChild(createSvgElement("line", {
            x1: margin.left, y1: top, x2: width - margin.right, y2: top,
            class: "chart-grid-line"
        }));
        const label = createSvgElement("text", {
            x: margin.left - 8, y: middle + 3, "text-anchor": "end",
            class: "chart-axis-label home-pyramid-year-label"
        });
        label.textContent = `${group.start}–${group.start + 4}`;
        const menBar = createSvgElement("rect", {
            x: center - xMen(group.men), y: top + 1, width: xMen(group.men), height: Math.max(1, rowHeight - 2),
            class: "home-pyramid-men"
        });
        const womenBar = createSvgElement("rect", {
            x: center, y: top + 1, width: xWomen(group.women), height: Math.max(1, rowHeight - 2),
            class: "home-pyramid-women"
        });
        svg.append(menBar, womenBar, label);
        bars.set(group.start, { menBar, womenBar });
    });
    svg.appendChild(createSvgElement("line", {
        x1: margin.left, y1: height - margin.bottom,
        x2: width - margin.right, y2: height - margin.bottom,
        class: "chart-grid-line"
    }));
    svg.appendChild(createSvgElement("line", {
        x1: center, y1: margin.top, x2: center, y2: height - margin.bottom,
        class: "home-pyramid-axis"
    }));
    const legendX = width - margin.right - 104;
    svg.appendChild(createSvgElement("rect", {
        x: legendX - 10, y: margin.top + 5, width: 114, height: 50, rx: 6,
        class: "home-pyramid-legend-background"
    }));
    [["Muži", "home-pyramid-men"], ["Ženy", "home-pyramid-women"]]
        .forEach(([text, className], index) => {
            const legendY = margin.top + 20 + index * 20;
            svg.appendChild(createSvgElement("rect", {
                x: legendX, y: legendY - 6, width: 14, height: 12, rx: 2, class: className
            }));
            const legend = createSvgElement("text", {
                x: legendX + 22, y: legendY + 5, class: "chart-axis-label home-pyramid-legend"
            });
            legend.textContent = text;
            svg.appendChild(legend);
        });

    const { tooltip, texts: [yearText, menText, womenText], height: tooltipHeight } =
        createHomeTooltip(175, 3);
    groups.forEach((group, index) => {
        const top = margin.top + index * rowHeight;
        const barsForGroup = bars.get(group.start);
        const hoverRow = createSvgElement("rect", {
            x: margin.left, y: top, width: plotWidth, height: rowHeight,
            class: "chart-histogram-hover", role: "img", tabindex: 0,
            "aria-label": `Ročník ${group.start} až ${group.start + 4}: muži ${group.men}, ženy ${group.women}`
        });
        const show = () => {
            const tooltipY = Math.min(
                Math.max(top + (rowHeight - tooltipHeight) / 2, margin.top),
                height - margin.bottom - tooltipHeight
            );
            tooltip.setAttribute("transform", `translate(${Math.max(0, center - 87)} ${tooltipY})`);
            yearText.textContent = `Ročník: ${group.start}–${group.start + 4}`;
            menText.textContent = `Muži: ${formatThousands(group.men)}`;
            womenText.textContent = `Ženy: ${formatThousands(group.women)}`;
            tooltip.classList.add("is-visible");
            barsForGroup.menBar.classList.add("is-active");
            barsForGroup.womenBar.classList.add("is-active");
        };
        const hide = () => {
            tooltip.classList.remove("is-visible");
            barsForGroup.menBar.classList.remove("is-active");
            barsForGroup.womenBar.classList.remove("is-active");
        };
        bindHoverEvents(hoverRow, show, hide);
        svg.appendChild(hoverRow);
    });
    svg.appendChild(tooltip);
    [
        [center - halfWidth / 2, "Muži"],
        [center + halfWidth / 2, "Ženy"]
    ].forEach(([labelX, text]) => {
        addHomeAxisTitle(svg, text, labelX, height - 10);
    });
    addHomeAxisTitle(svg, "Rok narození", 18, margin.top + plotHeight / 2, true);
    container.appendChild(svg);
}

const homeSeasonSummaryPromise = loadSeasonSummary();
const homeSexSelects = document.querySelectorAll(".home-sex-select");

function selectHomeChartSex(data, selectedSex) {
    homeSexSelects.forEach(select => {
        select.value = selectedSex;
    });
    renderPlayerCountChart(data, selectedSex);
    renderMedianAgeChart(data, selectedSex);
}

homeSeasonSummaryPromise
    .then(data => {
        homeSexSelects.forEach(select => {
            select.addEventListener("change", () => selectHomeChartSex(data, select.value));
        });
        selectHomeChartSex(data, "all");
    })
    .catch(() => {
        document.getElementById("home-player-count").textContent =
            "Graf se nepodařilo načíst.";
        document.getElementById("home-median-age").textContent =
            "Graf se nepodařilo načíst.";
    });

const homeSeasonLabel = formatSeason(DEFAULT_SEASON);
document.querySelectorAll(".last-updated-date").forEach(element => {
    element.textContent = `Stránka naposledy aktualizována ${LAST_UPDATED_DATE}`;
});
document.querySelectorAll(".latest-ranking-date").forEach(element => {
    element.textContent = `Žebříčky k ${LATEST_RANKING_DATE}`;
});
document.querySelectorAll(".next-ranking-update").forEach(element => {
    element.textContent = `Příští aktualizace žebříčků proběhne ${NEXT_RANKING_DATE}`;
});
const homeSeasonElements = document.querySelectorAll(".home-season");
homeSeasonElements.forEach(element => {
    element.textContent = homeSeasonLabel;
});
document.getElementById("home-women-ranking-link").href =
    `hraci.html?sezona=${DEFAULT_SEASON}&pohlavi=Z`;
document.getElementById("home-women-movers-link").href =
    `skokani.html?sezona=${DEFAULT_SEASON}&pohlavi=Z`;
document.getElementById("home-men-ranking-link").href =
    `hraci.html?sezona=${DEFAULT_SEASON}&pohlavi=M`;
document.getElementById("home-men-movers-link").href =
    `skokani.html?sezona=${DEFAULT_SEASON}&pohlavi=M`;

const rankingColumns = [
    { key: "Pořadí", label: "#" },
    { key: "Hráč", label: "Hráč" },
    { key: "Oddíl", label: "Oddíl" },
    { key: "STR", label: "STR" }
];
const moverColumns = [
    { key: "Pořadí", label: "#" },
    { key: "Hráč", label: "Hráč" },
    { key: "Oddíl", label: "Oddíl" },
    { key: "STR změna", label: "STR\nzměna" }
];

const rankingSeasonPromises = new Map();

function loadRankingSeason(season) {
    if (!rankingSeasonPromises.has(season)) {
        rankingSeasonPromises.set(season, loadCsv(`csv/ranking_${season - 1}_${season}.csv`));
    }
    return rankingSeasonPromises.get(season);
}

function renderHomeSeasonCharts(data) {
    const associations = associationStatistics(data);
    renderAssociationBarChart("home-association-count", associations, "count", "Počet hráčů");
    renderAssociationBarChart("home-association-median", associations, "median", "Medián STR");
    renderHistogram(data);
    renderBirthYearPyramid(data);
}

function showHomeSeasonChartErrors() {
    ["home-histogram", "home-association-count", "home-association-median", "home-birth-year-pyramid"]
        .forEach(id => {
            document.getElementById(id).textContent = "Graf se nepodařilo načíst.";
        });
    document.getElementById("home-histogram-stats").textContent = "";
}

const homeChartSeasonSelects = document.querySelectorAll(".home-chart-season");
let requestedHomeChartSeason = DEFAULT_SEASON;
let homeSeasonChartsRequested = false;

function selectHomeChartSeason(season) {
    requestedHomeChartSeason = season;
    homeChartSeasonSelects.forEach(select => {
        select.value = season;
    });
    loadRankingSeason(season)
        .then(data => {
            if (season === requestedHomeChartSeason) renderHomeSeasonCharts(data);
        })
        .catch(() => {
            if (season === requestedHomeChartSeason) showHomeSeasonChartErrors();
        });
}

homeChartSeasonSelects.forEach(select => {
    SEASONS.slice().reverse().forEach(season => {
        const option = document.createElement("option");
        option.value = season;
        option.textContent = formatSeason(season);
        select.appendChild(option);
    });
    select.value = DEFAULT_SEASON;
    select.addEventListener("change", () => {
        homeSeasonChartsRequested = true;
        selectHomeChartSeason(Number(select.value));
    });
});

if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
        if (!entries[0].isIntersecting) return;
        observer.disconnect();
        if (!homeSeasonChartsRequested) selectHomeChartSeason(requestedHomeChartSeason);
    }, { rootMargin: "400px" });
    observer.observe(document.getElementById("home-association-count"));
} else {
    selectHomeChartSeason(DEFAULT_SEASON);
}

loadCsv(`csv/home_top_${DEFAULT_SEASON - 1}_${DEFAULT_SEASON}.csv`)
    .then(data => {
        for (const [sex, label] of [["M", "men"], ["Z", "women"]]) {
            const ranking = filterAndRankRows(
                data, row => row.Typ === "ranking" && row.Pohlaví === sex, "STR"
            );
            const movers = filterAndRankRows(
                data, row => row.Typ === "movers" && row.Pohlaví === sex, "STR změna"
            );
            renderTopTable(ranking, `home-${label}-ranking`, rankingColumns);
            renderTopTable(movers, `home-${label}-movers`, moverColumns);
        }
    })
    .catch(() => {
        const message = "Data se nepodařilo načíst. Zkuste stránku obnovit.";
        ["home-men-ranking", "home-women-ranking", "home-men-movers", "home-women-movers"]
            .forEach(id => showTableError(id, message));
    });
