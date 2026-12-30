# Измереният релеф на долината „Подковата“ (Copernicus DEM GLO-30) → shared/podkova-relief.js. Пуска се рядко: python3 tools/geo/podkova.py плочка.tif
# Плочка: https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N45_00_E028_00_DEM/Copernicus_DSM_COG_10_N45_00_E028_00_DEM.tif (нужни: tifffile, imagecodecs, numpy)
import sys, base64, os, numpy as np, tifffile
LON, LAT, K, S, N = 28.487, 45.1762, 16, 6, 81  # хълмът в средата; 1 метър в играта = 16 истински; стъпка 6 м; 81 × 81 точки
a = tifffile.TiffFile(sys.argv[1]).pages[0].asarray().astype(float); H, W = a.shape
KX, KZ = 111320 * np.cos(np.radians(LAT)), 111200
g = np.zeros((N, N)); h = S * K / 2
for j in range(N):
    for i in range(N):
        x, z = (i - N // 2) * S * K, (j - N // 2) * S * K
        lo0, lo1 = LON + (x - h) / KX, LON + (x + h) / KX; la0, la1 = LAT - (z + h) / KZ, LAT - (z - h) / KZ
        g[j, i] = a[int((46 - la1) * H):int((46 - la0) * H) + 1, int((lo0 - 28) * W):int((lo1 - 28) * W) + 1].mean()
q = np.clip(np.round(g / 1.5), 0, 255).astype('uint8')
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../shared/podkova-relief.js')
open(out, 'w').write("// Сглобява се от tools/geo/podkova.py. Измерени височини (Copernicus DEM GLO-30, © DLR e.V. 2010-2014 и © Airbus Defence and Space GmbH 2014-2018, предоставени по програма COPERNICUS от Европейския съюз и ESA).\n"
  f"export const RELIEF = {{ n: {N}, step: {S}, unit: {1.5 / K}, data: '{base64.b64encode(q.tobytes()).decode()}' }};\n")
print(q.shape, g.min(), g.max())
