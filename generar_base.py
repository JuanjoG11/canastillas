import openpyxl
from collections import Counter, defaultdict

src = r'C:\Users\Juanjo\Downloads\cubetas (1).xlsx'
out = r'C:\Users\Juanjo\Documents\canastillas\cargue_cubetas_consolidado.xlsx'

wb = openpyxl.load_workbook(src, read_only=True)
ws = wb['Inventario']
rows = ws.iter_rows(values_only=True)
headers = [str(c).strip().upper() if c is not None else '' for c in next(rows)]
idx = {h: i for i, h in enumerate(headers)}
gi = lambda r, k: r[idx[k]] if k in idx and idx[k] < len(r) else None

cajas = {}
zonas_caja = defaultdict(set)
for r in rows:
    if r is None or all(c is None for c in r):
        continue
    caja = str(gi(r, 'CAJA_REAL') or '').strip()
    zona = str(gi(r, 'BATCH') or '').strip()
    if not caja or not zona:
        continue
    zonas_caja[caja].add(zona)
    if caja in cajas:
        cajas[caja]['productos'] += 1
        try:
            cajas[caja]['cantidad'] += float(gi(r, 'CANTIDAD') or 0)
        except (TypeError, ValueError):
            pass
        # conservar el estado mas severo
        est = str(gi(r, 'ESTADO_CAJA') or '').strip()
        if est == 'A VERIFICAR. .' and cajas[caja]['estado'] == 'CORRECTA':
            cajas[caja]['estado'] = est
    else:
        cajas[caja] = {
            'zona': zona,
            'estado': str(gi(r, 'ESTADO_CAJA') or '').strip(),
            'cliente': str(gi(r, 'NOMBRE_CLIENTE') or '').strip(),
            'cliente_id': str(gi(r, 'CLIENTE_ID') or '').strip(),
            'pedido': str(gi(r, 'NRO_PEDIDO') or '').strip(),
            'documento': str(gi(r, 'DOCUMENTO') or '').strip(),
            'sscc': str(gi(r, 'SSCC') or '').strip(),
            'fecha_picking': str(gi(r, 'FECHA_PICKING') or '')[:10],
            'nro_caja': str(gi(r, 'NRO_CAJA') or '').strip(),
            'peso_real': gi(r, 'PESO_REAL'),
            'peso_vacia': gi(r, 'PESO_CAJA_VACIA'),
            'cantidad': 0,
            'productos': 0,
        }
        try:
            cajas[caja]['cantidad'] = float(gi(r, 'CANTIDAD') or 0)
        except (TypeError, ValueError):
            pass
        cajas[caja]['productos'] = 1

multi_zona = {c: z for c, z in zonas_caja.items() if len(z) > 1}
print('Cajas en mas de una zona:', len(multi_zona))
for c, z in list(multi_zona.items())[:10]:
    print('  ', c, sorted(z))

wb.close()

# Escribir consolidado
wbo = openpyxl.Workbook()
wso = wbo.active
wso.title = 'CARGUE'
wso.append(['CAJA_REAL', 'BATCH_ZONA', 'NRO_CAJA', 'SSCC', 'CLIENTE_ID', 'NOMBRE_CLIENTE',
            'NRO_PEDIDO', 'DOCUMENTO', 'FECHA_PICKING', 'ESTADO_CAJA',
            'PRODUCTOS', 'CANTIDAD_TOTAL', 'PESO_CAJA_VACIA', 'PESO_REAL'])
orden = sorted(cajas.items(), key=lambda kv: (kv[1]['zona'], kv[0]))
for caja, c in orden:
    wso.append([caja, c['zona'], c['nro_caja'], c['sscc'], c['cliente_id'], c['cliente'],
                c['pedido'], c['documento'], c['fecha_picking'], c['estado'],
                c['productos'], c['cantidad'], c['peso_vacia'], c['peso_real']])
wbo.save(out)
print('Cajas escritas:', len(cajas))
print('Archivo:', out)
