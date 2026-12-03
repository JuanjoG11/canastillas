import openpyxl
from collections import Counter, defaultdict

f = r'C:\Users\Juanjo\Downloads\cubetas (1).xlsx'
wb = openpyxl.load_workbook(f, read_only=True)
ws = wb['Inventario']
rows = ws.iter_rows(values_only=True)
headers = [str(c).strip().upper() if c is not None else '' for c in next(rows)]
idx = {h: i for i, h in enumerate(headers)}
print('Columnas clave presentes:')
for k in ['BATCH', 'CAJA_REAL', 'NRO_PEDIDO', 'DOCUMENTO', 'NOMBRE_CLIENTE', 'FECHA_PICKING', 'ESTADO_CAJA']:
    print(f"  {k}: {'SI' if k in idx else 'NO'} (pos {idx.get(k)})")

porZona = defaultdict(set)       # zona -> cajas unicas
errores = []
duplicados = Counter()
filas = 0
sinZona = 0
sinCaja = 0
fechas = Counter()
estados = Counter()
for n, r in enumerate(rows, start=2):
    if r is None or all(c is None for c in r):
        continue
    filas += 1
    zona = str(r[idx.get('BATCH', -1)] or '').strip()
    caja = str(r[idx.get('CAJA_REAL', -1)] or '').strip()
    if not zona:
        sinZona += 1
        continue
    if not caja:
        sinCaja += 1
        continue
    if caja in porZona[zona]:
        duplicados[(zona, caja)] += 1
        continue
    porZona[zona].add(caja)
    fp = r[idx.get('FECHA_PICKING', -1)]
    fechas[str(fp)[:10] if fp else ''] += 1
    estados[str(r[idx.get('ESTADO_CAJA', -1)] or '').strip()] += 1

total_cajas = sum(len(v) for v in porZona.values())
print()
print(f"Filas de datos: {filas}")
print(f"Sin zona (batch): {sinZona} | Sin CAJA_REAL: {sinCaja}")
print(f"Zonas (batches) distintas: {len(porZona)}")
print(f"Cajas unicas totales: {total_cajas}")
print(f"Duplicados zona+caja: {sum(duplicados.values())}")
if duplicados:
    for (z, c), k in list(duplicados.items())[:10]:
        print(f"  dup: zona {z} caja {c} x{k}")
print()
print('Fecha picking:', fechas.most_common(5))
print('Estado caja:', estados.most_common())
print()
print('Zonas y cajas:')
for z in sorted(porZona):
    print(f"  {z}: {len(porZona[z])} cajas")
wb.close()
