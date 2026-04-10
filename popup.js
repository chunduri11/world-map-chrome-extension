const svg = document.getElementById("map");
const card = document.getElementById("country-card");
const flagEl = document.getElementById("flag");
const nameEl = document.getElementById("country-name");
const populationEl = document.getElementById("population");
const areaEl = document.getElementById("area");

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 500;
const countryCache = new Map();
let activePath = null;

function project([lon, lat]) {
  const x = ((lon + 180) / 360) * MAP_WIDTH;
  const y = ((90 - lat) / 180) * MAP_HEIGHT;
  return [x, y];
}

function ringToPath(ring) {
  if (!ring || ring.length === 0) {
    return "";
  }

  const [firstX, firstY] = project(ring[0]);
  let d = `M ${firstX} ${firstY}`;
  for (let i = 1; i < ring.length; i += 1) {
    const [x, y] = project(ring[i]);
    d += ` L ${x} ${y}`;
  }
  d += " Z";
  return d;
}

function geometryToPath(geometry) {
  if (!geometry || !geometry.coordinates) {
    return "";
  }

  if (geometry.type === "Polygon") {
    return geometry.coordinates.map(ringToPath).join(" ");
  }

  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates
      .flatMap((polygon) => polygon.map(ringToPath))
      .join(" ");
  }

  return "";
}

function formatNumber(value) {
  if (typeof value !== "number") {
    return "-";
  }
  return value.toLocaleString("en-US");
}

function setActivePath(pathEl) {
  if (activePath) {
    activePath.classList.remove("active");
  }
  activePath = pathEl;
  activePath.classList.add("active");
}

function showCountryCard(country) {
  const countryName = country?.name?.common || "Unknown";
  const flagUrl = country?.flags?.png || "";

  nameEl.textContent = countryName;
  flagEl.src = flagUrl;
  flagEl.alt = `${countryName} flag`;
  populationEl.textContent = formatNumber(country?.population);
  areaEl.textContent =
    typeof country?.area === "number"
      ? `${formatNumber(country.area)} km²`
      : "-";

  card.classList.remove("hidden");
}

async function fetchCountry(iso3, fallbackName) {
  if (!iso3) {
    return {
      name: { common: fallbackName || "Unknown" },
      population: null,
      area: null,
      flags: { png: "" }
    };
  }

  if (countryCache.has(iso3)) {
    return countryCache.get(iso3);
  }

  const response = await fetch(
    `https://restcountries.com/v3.1/alpha/${iso3}?fields=name,flags,population,area`
  );
  if (!response.ok) {
    throw new Error(`Country fetch failed for ${iso3}`);
  }

  const data = await response.json();
  const country = Array.isArray(data) ? data[0] : data;
  countryCache.set(iso3, country);
  return country;
}

function showLoading(fallbackName) {
  nameEl.textContent = fallbackName || "Loading...";
  flagEl.src = "";
  flagEl.alt = "";
  populationEl.textContent = "Loading...";
  areaEl.textContent = "Loading...";
  card.classList.remove("hidden");
}

function showFallback(name) {
  showCountryCard({
    name: { common: name || "Unknown" },
    population: null,
    area: null,
    flags: { png: "" }
  });
}

function buildCountryPaths(featureCollection) {
  const fragment = document.createDocumentFragment();
  const features = featureCollection?.features || [];

  for (const feature of features) {
    const d = geometryToPath(feature.geometry);
    if (!d) {
      continue;
    }

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    path.setAttribute("class", "country");

    const countryName = feature?.properties?.name || "Unknown";
    const iso3 = feature?.properties?.["ISO3166-1-Alpha-3"] || "";
    path.dataset.countryName = countryName;
    path.dataset.iso3 = iso3;
    path.setAttribute("title", countryName);

    path.addEventListener("click", async () => {
      setActivePath(path);
      showLoading(countryName);

      try {
        const country = await fetchCountry(iso3, countryName);
        showCountryCard(country);
      } catch (error) {
        console.error(error);
        showFallback(countryName);
      }
    });

    fragment.appendChild(path);
  }

  svg.appendChild(fragment);
}

async function init() {
  try {
    const response = await fetch(chrome.runtime.getURL("countries.geojson"));
    const geojson = await response.json();
    buildCountryPaths(geojson);
  } catch (error) {
    console.error(error);
    card.classList.remove("hidden");
    nameEl.textContent = "Failed to load map";
    populationEl.textContent = "-";
    areaEl.textContent = "-";
    flagEl.src = "";
  }
}

init();
