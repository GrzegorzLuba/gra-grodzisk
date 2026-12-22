# Jazda po Grodzisku

Gra 3D w przeglądarce: jazda motocyklem po prawdziwych drogach gminy Grodzisk (17-315, powiat siemiatycki, woj. podlaskie). Działa na telefonie i komputerze, bez kluczy API i bez opłat.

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
- `satelita.jpg`: zdjęcie satelitarne gminy, podłoże pól i łąk
- `tekstury/`: nawierzchnie, ściany, dachy, drzewa i niebo
- `zdjecia/`: prawdziwe zdjęcia domów (patrz niżej)
- `three.min.js`: biblioteka Three.js 0.159 (licencja MIT)
- `narzedzia/`: skrypty Pythona, które przygotowały `mapa.json`

Lokalnie uruchom `python -m http.server` w tym folderze i otwórz `http://localhost:8000`. Otwarcie `index.html` prosto z dysku nie zadziała.

## Prawdziwe zdjęcia domów

Wrzuć zdjęcie ściany do `zdjecia/` i dopisz je w `zdjecia/domy.json` pod adresem domu:

```json
{
  "Polna 22": "polna-22.jpg",
  "Polna 28": {"front": "polna-28.jpg", "lewa": "polna-28-bok.jpg"}
}
```

`front` to ściana od ulicy, a `lewa`, `prawa` i `tyl` to pozostałe. Zdjęcie powinno być zrobione na wprost i przycięte do samej ściany, bez dachu. Repozytorium jest publiczne, więc nie wrzucaj zdjęć z widocznymi ludźmi, tablicami rejestracyjnymi ani cudzych domów bez zgody.

## Co jest prawdziwe, a co umowne

Układ dróg, obrysy budynków, numery domów, lasy i ukształtowanie terenu pochodzą z map, a kolory pól ze zdjęcia satelitarnego z 27 czerwca 2026. Wysokość i wygląd większości budynków, pojedyncze drzewa, wygląd kościołów i cerkwi oraz dokładne miejsca tablic są umowne.

## Źródła danych

- Mapa: © współtwórcy [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), przez [Overture Maps](https://overturemaps.org) 2026-12-16; część budynków: Microsoft ML Buildings i Esri Community Maps
- Wysokości: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen)
- Podłoże: zmodyfikowane dane Copernicus Sentinel 2026 (Sentinel-2, 27 czerwca 2026)
- Tekstury, niebo i modele drzew: [Poly Haven](https://polyhaven.com) (CC0), przerobione
