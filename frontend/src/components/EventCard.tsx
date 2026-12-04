import { Calendar, Clock, MapPin, ExternalLink } from "lucide-react";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface SportEvent {
  title: string;
  event_date: string | null;
  time: string | null;
  location: string | null;
  /** Uzupełniane przez scraper (geocoding.py); starsze dane mogą ich nie mieć. */
  city?: string | null;
  lat?: number | null;
  lon?: number | null;
  discipline: string;
  url: string | null;
  summary: string;
  source_page: string;
  first_seen: string;
}

interface EventCardProps {
  event: SportEvent;
  cityName?: string | null;
  distanceKm?: number | null;
}

export function EventCard({ event, cityName, distanceKm }: EventCardProps) {
  const formattedDate = event.event_date
    ? new Date(event.event_date).toLocaleDateString("pl-PL", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Data nieokreślona";

  return (
    <Card className="flex flex-col justify-between transition-shadow hover:shadow-md">
      <div>
        <CardHeader className="space-y-2 pb-3">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="secondary" className="capitalize">
              {event.discipline}
            </Badge>
            {distanceKm != null && (
              <Badge variant="outline">~{Math.round(distanceKm)} km</Badge>
            )}
          </div>
          <CardTitle className="text-lg leading-snug">
            {event.title}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-1.5 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-primary" />
              <span>{formattedDate}</span>
            </div>

            {event.time && (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-primary" />
                <span>Godz. {event.time}</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-primary" />
              <span>
                {event.location ?? "Lokalizacja nieokreślona"}
                {cityName &&
                  !(event.location ?? "").toLowerCase().includes(cityName.toLowerCase()) &&
                  ` (${cityName})`}
              </span>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-foreground/90">
            {event.summary}
          </p>
        </CardContent>
      </div>

      <CardFooter className="pt-2">
        {event.url && (
        <a
          href={event.url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "default" }), "w-full")}
        >
          Przejdź do strony wydarzenia
          <ExternalLink className="ml-2 h-4 w-4" />
        </a>
        )}
      </CardFooter>
    </Card>
  );
}