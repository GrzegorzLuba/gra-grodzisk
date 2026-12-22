# Jazda po Grodzisku

Gra 3D w przeglądarce: jazda autem po prawdziwych drogach gminy Grodzisk (17-315, powiat siemiatycki, woj. podlaskie). Działa na telefonie i komputerze, bez kluczy API i bez opłat.

- **Kursy na czas:** dojedź do wskazanej wsi, zanim skończy się czas. Trasę pokazują strzałka i mapka.
- **Jazda bez celu:** jeździsz, gdzie chcesz. Na dużej mapie dotknij nazwy wsi, aby się tam przenieść.

## Sterowanie

| | Telefon | Komputer |
|---|---|---|
| Skręt | kierownica pod lewym kciukiem | strzałki lub A, D |
| Gaz, hamulec i wstecz | pedały pod prawym kciukiem | strzałki lub W, S |
| Widok, powrót na drogę, mapa | ikony na ekranie | C, R, M |

## Pliki

- `index.html`: wygląd i przyciski
- `gra.js`: cała gra (świat, jazda, kursy)
- `mapa.json`: drogi, budynki, lasy i wysokości terenu
- `three.min.js`: biblioteka Three.js 0.159 (licencja MIT)
- `narzedzia/`: skrypty Pythona, które przygotowały `mapa.json`

Lokalnie uruchom `python -m http.server` w tym folderze i otwórz `http://localhost:8000`. Otwarcie `index.html` prosto z dysku nie zadziała.

## Co jest prawdziwe, a co umowne

Układ i nawierzchnia dróg, obrysy budynków, lasy i ukształtowanie terenu pochodzą z map. Wysokość i kolory większości budynków, uprawy na polach, pojedyncze drzewa, wygląd kościołów i cerkwi oraz dokładne miejsca tablic są umowne.

## Źródła danych

- Mapa: © współtwórcy [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), przez [Overture Maps](https://overturemaps.org) 2026-12-16; część budynków: Microsoft ML Buildings i Esri Community Maps
- Wysokości: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen)
