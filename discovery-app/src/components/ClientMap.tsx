"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { distanceKm, type Client, type Place } from "@/lib/data";
import { typeColor } from "@/lib/colors";
import { BRAND, shortProduct } from "@/lib/brand";

type Props = {
  all: Client[];
  matches: Client[];
  active: boolean;
  place: Place | null;
  firm: string;
  focusId: number | null;
  nearbyIds: Set<number>;
  rankIds: number[]; // the nearest few, drawn as numbered pins that match the list on the left
};

const FOOTPRINT: Leaflet.LatLngBoundsExpression = [[28.2, 69.8], [32.2, 73.8]]; // south Punjab, where most clients are

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const PRECISE = new Set<Client["geo"]>(["exact", "street"]);
const NOTE: Record<Client["geo"], string> = {
  exact: "Exact location",
  street: "Street-level location",
  area: "Approximate · area only",
  city: "Approximate · city only",
  default: "Location not on file",
};

/** Teardrop pin with the Edusoft mark for clients we can place exactly; a small dashed badge for approximate ones. */
function pinHtml(c: Client, rank: number, near: boolean) {
  if (PRECISE.has(c.geo) || rank) {
    return `<div class="pin-x${near ? " near" : ""}${rank ? " ranked" : ""}">
      <svg viewBox="0 0 30 38" aria-hidden="true"><path d="M15 36.5S27 24.2 27 14.6A12 12 0 0 0 3 14.6C3 24.2 15 36.5 15 36.5z"/></svg>
      <img src="${BRAND.mark}" alt="">${rank ? `<b>${rank}</b>` : ""}
    </div>`;
  }
  return `<div class="pin-a${near ? " near" : ""}"><img src="${BRAND.mark}" alt=""></div>`;
}

function cardHtml(c: Client, place: Place | null) {
  const where = [c.area, c.city].filter(Boolean).join(", ") || "Location not recorded";
  const sw = c.deployed.length ? c.deployed.map(shortProduct).join(" · ") : "Edusoft software";
  const km = place ? distanceKm(place.center, [c.lat, c.lng]) : null;
  return `<div class="card">
    <div class="card-name">${esc(c.name)}</div>
    <div class="card-tags"><span style="--dot:${typeColor(c.type)}">${esc(c.type)}</span>${km != null && km < 60 ? `<span>${km < 1 ? "under 1" : km.toFixed(1)} km from you</span>` : ""}</div>
    <div class="card-row"><small>Runs</small>${esc(sw)}</div>
    <div class="card-row"><small>Where</small>${esc(where)}</div>
    <div class="card-note ${PRECISE.has(c.geo) ? "ok" : ""}">${NOTE[c.geo]}</div>
  </div>`;
}

export default function ClientMap({ all, matches, active, place, firm, focusId, nearbyIds, rankIds }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const [L, setL] = useState<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const dots = useRef<Leaflet.LayerGroup | null>(null);
  const cluster = useRef<Leaflet.MarkerClusterGroup | null>(null);
  const area = useRef<Leaflet.LayerGroup | null>(null);
  const ranked = useRef<Leaflet.LayerGroup | null>(null); // numbered pins stay out of clusters
  const label = useRef<Leaflet.Marker | null>(null);
  const markers = useRef(new Map<number, Leaflet.Marker>());

  // 1. create the map once (Leaflet + markercluster need `window`, so load them here)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const leaflet = (await import("leaflet")).default;
      (window as unknown as { L: typeof Leaflet }).L = leaflet;
      await import("leaflet.markercluster");
      if (cancelled || !el.current || map.current) return;
      const m = leaflet.map(el.current, { zoomControl: false, preferCanvas: true, minZoom: 3 });
      leaflet.control.zoom({ position: "bottomright" }).addTo(m);
      leaflet
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19,
        })
        .addTo(m);
      m.setView([30.4, 69.5], 4);
      setTimeout(() => !cancelled && m.flyToBounds(FOOTPRINT, { duration: 1.8 }), 400);
      dots.current = leaflet.layerGroup().addTo(m);
      cluster.current = leaflet
        .markerClusterGroup({
          showCoverageOnHover: false,
          maxClusterRadius: (z) => (z >= 15 ? 28 : 50),
          spiderfyOnMaxZoom: true,
          chunkedLoading: true,
          iconCreateFunction: (cl) => {
            const n = cl.getChildCount();
            const size = n < 10 ? 34 : n < 50 ? 40 : n < 200 ? 48 : 56;
            return leaflet.divIcon({ html: `<span>${n}</span>`, className: "cluster", iconSize: [size, size] });
          },
        })
        .addTo(m);
      area.current = leaflet.layerGroup().addTo(m);
      ranked.current = leaflet.layerGroup().addTo(m);
      map.current = m;
      setL(leaflet);
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // 2. faint footprint of every client, always visible
  useEffect(() => {
    if (!L || !dots.current) return;
    dots.current.clearLayers();
    all.forEach((c) =>
      L.circleMarker([c.lat, c.lng], { radius: 2, stroke: false, fillColor: "#029640", fillOpacity: 0.16, interactive: false }).addTo(dots.current!),
    );
  }, [L, all]);

  // 3. matching clients as pins
  useEffect(() => {
    if (!L || !cluster.current || !ranked.current) return;
    cluster.current.clearLayers();
    ranked.current.clearLayers();
    markers.current.clear();
    if (!active) return;
    const list = matches.map((c) => {
      const rank = rankIds.indexOf(c.id) + 1;
      const precise = PRECISE.has(c.geo) || rank > 0;
      const mk = L.marker([c.lat, c.lng], {
        icon: L.divIcon({
          className: "pin",
          html: pinHtml(c, rank, nearbyIds.has(c.id)),
          iconSize: precise ? [30, 38] : [20, 20],
          iconAnchor: precise ? [15, 37] : [10, 10],
          popupAnchor: precise ? [0, -34] : [0, -10],
        }),
        keyboard: false,
        zIndexOffset: rank ? 900 - rank : precise ? 100 : 0,
        title: c.name,
      });
      mk.bindPopup(cardHtml(c, place), { className: "glass-pop", closeButton: false, maxWidth: 280, autoPanPadding: [60, 60] });
      markers.current.set(c.id, mk);
      return mk;
    });
    const isRanked = (mk: Leaflet.Marker) => rankIds.some((id) => markers.current.get(id) === mk);
    cluster.current.addLayers(list.filter((mk) => !isRanked(mk)));
    list.filter(isRanked).forEach((mk) => ranked.current!.addLayer(mk));
  }, [L, matches, active, nearbyIds, rankIds, place]);

  // 4. the customer: radius ring + dark "you" pin
  useEffect(() => {
    if (!L || !area.current) return;
    area.current.clearLayers();
    label.current = null;
    if (!place) return;
    L.circle(place.center, { radius: place.radiusKm * 1000, color: BRAND.accent, weight: 1.5, dashArray: "4 6", fillColor: BRAND.accent, fillOpacity: 0.04, interactive: false }).addTo(area.current);
    label.current = L.marker(place.center, {
      icon: L.divIcon({ className: "prospect", html: `<div><b></b><span></span></div>`, iconSize: [0, 0] }),
      zIndexOffset: 2000,
      interactive: false,
    }).addTo(area.current);
  }, [L, place]);

  // the firm name only relabels the pin; it never moves the camera
  useEffect(() => {
    const span = label.current?.getElement()?.querySelector("span");
    if (span) span.textContent = firm.trim() ? `You · ${firm.trim()}` : "You are here";
  }, [firm, place, L]);

  // 5. camera: fly whenever the filters or the location change
  useEffect(() => {
    const m = map.current;
    if (!L || !m) return;
    const near = matches.filter((c) => nearbyIds.has(c.id)).map((c) => [c.lat, c.lng] as [number, number]);
    const wide = window.innerWidth >= 1024;
    const pad = wide ? { paddingTopLeft: [440, 40] as [number, number], paddingBottomRight: [380, 60] as [number, number] } : { padding: [24, 24] as [number, number] };
    if (place && active && near.length) {
      m.flyToBounds(L.latLngBounds([...near, place.center]), { ...pad, maxZoom: place.kind !== "city" ? 15 : 13, duration: 1.1 });
    } else if (place) {
      m.flyToBounds(L.latLng(place.center).toBounds(place.radiusKm * 2000), { ...pad, maxZoom: place.kind !== "city" ? 14 : 12, duration: 1.1 });
    } else if (active && matches.length) {
      m.flyToBounds(L.latLngBounds(matches.map((c) => [c.lat, c.lng] as [number, number])), { ...pad, maxZoom: 12, duration: 1.1 });
    } else if (!active) {
      m.flyToBounds(FOOTPRINT, { ...pad, duration: 1.1 });
    }
  }, [L, matches, active, place, nearbyIds]);

  // 6. focus one client picked from a list
  useEffect(() => {
    if (focusId == null || !cluster.current) return;
    const mk = markers.current.get(focusId);
    if (!mk) return;
    if (ranked.current?.hasLayer(mk)) {
      map.current?.flyTo(mk.getLatLng(), Math.max(map.current.getZoom(), 16), { duration: 0.8 });
      setTimeout(() => mk.openPopup(), 850);
    } else cluster.current.zoomToShowLayer(mk, () => mk.openPopup());
  }, [focusId]);

  return (
    <>
      <div ref={el} className="absolute inset-0 z-0" role="region" aria-label="Map of Edusoft client businesses" />
      {active && (
        <div className="legend glass pointer-events-none absolute bottom-4 left-1/2 z-[5] flex -translate-x-1/2 items-center gap-4 rounded-full px-4 py-2 text-[12px] text-neutral-600 lg:bottom-5">
          <span className="flex items-center gap-1.5"><i className="lg-x" />Exact location</span>
          <span className="flex items-center gap-1.5"><i className="lg-a" />Approximate</span>
          {place && <span className="flex items-center gap-1.5"><i className="lg-you" />You</span>}
        </div>
      )}
    </>
  );
}
