import { useMemo, useState } from "react";
import eventsData from "../../scraper⁄bazadanych/wydarzenia_sportowe.json";
import { EventCard, type SportEvent } from "./components/EventCard";
import { Button } from "@/components/ui/button";
import { LocateFixed, MapPin } from "lucide-react";
import { CITIES, distanceKm, resolveEventCity, type Coords } from "@/lib/geo";

const ALL = "wszystkie";
const NO_ORIGIN = "";
const GEO_ORIGIN = "__geo__";
const RADIUS_OPTIONS = [10, 25, 50, 75, 100, 150, 200, 300];

/** Dzisiejsza data w strefie czasowej użytkownika, format YYYY-MM-DD (jak event_date). */
function todayIsoLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Wydarzenie się odbyło, jeśli jego ostatni dzień (end_date, a dla jednodniowych event_date)
 * jest wcześniejszy niż dziś. Brak daty = nie ukrywamy.
 */
function isPastEvent(event: SportEvent, today: string): boolean {
  const lastDay = event.end_date ?? event.event_date;
  return lastDay != null && lastDay.slice(0, 10) < today;
}

export default function App() {
  const allEvents: SportEvent[] = eventsData;
  const today = todayIsoLocal();
  // zakończone wydarzenia nie trafiają na stronę (dzisiejsze są jeszcze widoczne)
  const events = useMemo(
    () => allEvents.filter((event) => !isPastEvent(event, today)),
    [allEvents, today]
  );
  const [selectedDiscipline, setSelectedDiscipline] = useState<string>(ALL);
  const [origin, setOrigin] = useState<string>(NO_ORIGIN);
  const [geoCoords, setGeoCoords] = useState<Coords | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(50);

  // lokalizacja z danych scrapera (city/lat/lon); dla starszych danych – dopasowanie po tekście
  const eventsWithCity = useMemo(
    () =>
      events.map((event) => {
        if (event.lat != null && event.lon != null) {
          return {
            event,
            city: { name: event.city ?? "", lat: event.lat, lon: event.lon },
          };
        }
        const city = resolveEventCity(event);
        return { event, city: city && { name: city.name, lat: city.lat, lon: city.lon } };
      }),
    [events]
  );

  const originCoords: Coords | null =
    origin === GEO_ORIGIN
      ? geoCoords
      : CITIES.find((c) => c.name === origin) ?? null;

  const handleMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoError("Przeglądarka nie obsługuje geolokalizacji.");
      return;
    }
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setOrigin(GEO_ORIGIN);
      },
      () => setGeoError("Nie udało się pobrać lokalizacji (brak zgody lub błąd).")
    );
  };

  // unikalne dyscypliny z danych, posortowane alfabetycznie po polsku
  const disciplines = useMemo(
    () =>
      Array.from(new Set(events.map((e) => e.discipline))).sort((a, b) =>
        a.localeCompare(b, "pl")
      ),
    [events]
  );

  const { filteredEvents, unlocatedCount } = useMemo(() => {
    const byDiscipline = eventsWithCity.filter(
      ({ event }) => selectedDiscipline === ALL || event.discipline === selectedDiscipline
    );
    if (!originCoords) {
      return {
        filteredEvents: byDiscipline.map(({ event, city }) => ({ event, city, distance: null })),
        unlocatedCount: 0,
      };
    }
    const withDistance = byDiscipline.map(({ event, city }) => ({
      event,
      city,
      distance: city ? distanceKm(originCoords, city) : null,
    }));
    return {
      filteredEvents: withDistance
        .filter((e) => e.distance !== null && e.distance <= radiusKm)
        .sort((a, b) => a.distance! - b.distance!),
      unlocatedCount: withDistance.filter((e) => e.distance === null).length,
    };
  }, [eventsWithCity, selectedDiscipline, originCoords, radiusKm]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <span className="text-2xl font-extrabold tracking-tight text-primary">
            RUN.ING
          </span>
          <span className="text-sm text-muted-foreground">
            Liczba wydarzeń:{" "}
            <strong className="text-foreground">{filteredEvents.length}</strong>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Lokalne wydarzenia sportowe
          </h1>
          <p className="text-sm text-muted-foreground">
            Znajdź wydarzenia sportowe dopasowane do Twoich dyscyplin i przejdź do zapisów na stronie organizatora.
          </p>
        </div>

        {/* FILTR DYSCYPLIN */}
        <nav aria-label="Filtr dyscyplin" className="flex flex-wrap gap-2">
          {[ALL, ...disciplines].map((d) => (
            <Button
              key={d}
              size="sm"
              variant={selectedDiscipline === d ? "default" : "outline"}
              className="capitalize"
              aria-pressed={selectedDiscipline === d}
              onClick={() => setSelectedDiscipline(d)}
            >
              {d}
            </Button>
          ))}
        </nav>

        {/* FILTR LOKALIZACJI */}
        <div className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-end">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Twoje miasto</span>
            <select
              className="h-9 rounded-md border bg-background px-3 text-sm"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
            >
              <option value={NO_ORIGIN}>Dowolna lokalizacja</option>
              {geoCoords && <option value={GEO_ORIGIN}>Moja lokalizacja</option>}
              {CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <Button type="button" size="sm" variant="outline" onClick={handleMyLocation}>
            <LocateFixed className="mr-1 h-4 w-4" />
            Użyj mojej lokalizacji
          </Button>

          <label className="flex flex-col gap-1 text-sm sm:min-w-64">
            <span className="font-medium">
              Odległość: do <strong>{radiusKm} km</strong>
            </span>
            <input
              type="range"
              min={0}
              max={RADIUS_OPTIONS.length - 1}
              step={1}
              value={Math.max(0, RADIUS_OPTIONS.indexOf(radiusKm))}
              onChange={(e) => setRadiusKm(RADIUS_OPTIONS[Number(e.target.value)])}
              disabled={!originCoords}
              className="accent-primary disabled:opacity-50"
            />
          </label>

          <p className="flex items-center gap-1 text-xs text-muted-foreground sm:basis-full">
            <MapPin className="h-3.5 w-3.5" />
            {originCoords
              ? `Odległość w linii prostej od centrum miasta.${
                  unlocatedCount > 0
                    ? ` Pominięto ${unlocatedCount} wydarz. bez ustalonej lokalizacji.`
                    : ""
                }`
              : "Wybierz miasto, aby filtrować wydarzenia po odległości."}
          </p>
          {geoError && <p className="text-xs text-destructive sm:basis-full">{geoError}</p>}
        </div>

        <section
          aria-label="Lista wydarzeń sportowych"
          className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {filteredEvents.map(({ event, city, distance }) => (
            <EventCard
              key={`${event.url ?? "brak-url"}|${event.title}|${event.event_date ?? ""}`}
              event={event}
              cityName={city?.name || null}
              distanceKm={distance}
            />
          ))}
        </section>

        {filteredEvents.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Brak wydarzeń dla wybranych filtrów.
          </p>
        )}
      </main>
    </div>
  );
}