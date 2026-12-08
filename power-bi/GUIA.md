# Conectar Alquimia con Power BI

Power BI lee los datos a través del servidor, por https y con una clave propia. La base de datos queda cerrada.

## 1. Crear la clave en Railway
1. Generá una clave al azar. En PowerShell:
   ```powershell
   [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
   ```
2. En Railway, entrá al servicio **del servidor** (no al de MySQL) → **Variables** → nueva variable:
   - Nombre: `POWERBI_CLAVE`
   - Valor: la clave generada
3. Aplicá el cambio. El servidor se reinicia solo.

No subas la clave a GitHub. Para anularla, cambiá el valor en Railway.

## 2. Cargar los datos
En **Power BI Desktop** (no hace falta instalar nada más):

1. **Inicio → Transformar datos**. Se abre el editor de Power Query.
2. **Nuevo origen → Consulta en blanco → Editor avanzado**.
3. Borrá lo que haya, pegá la primera consulta de acá abajo y tocá **Listo**.
4. La primera vez te pide credenciales. Elegí **Básico** (no Anónimo):
   - Usuario: `powerbi`
   - Contraseña: la clave de Railway
   - Nivel: la dirección que termina en `/api/powerbi`
5. A la derecha, en **Nombre**, poné el título de la consulta (`pbi_ventas`). Las fórmulas usan esos nombres.
6. Repetí con las otras cinco. Ya no vuelve a pedir la clave.
7. **Cerrar y aplicar**.

Si te equivocaste de credenciales: **Configuración de origen de datos → Editar permisos**.

| Mensaje | Qué significa |
|---|---|
| 401 o "no se pudo autenticar" | Usuario o clave mal escritos, o elegiste Anónimo |
| 503 | Falta `POWERBI_CLAVE` en Railway o tiene menos de 32 caracteres |
| 429 | Demasiadas actualizaciones seguidas: esperá 15 minutos |

### pbi_ventas
```powerquery
let
    Datos = Json.Document(Web.Contents("https://alquimiahomedeco-production-ce3f.up.railway.app/api/powerbi", [RelativePath = "ventas"]), 65001),
    Tipos = {
        {"venta_id", Int64.Type},
        {"fecha", type date},
        {"hora", Int64.Type},
        {"estado", type text},
        {"metodo_pago", type text},
        {"cuotas", Int64.Type},
        {"vendedor", type text},
        {"cliente_id", Int64.Type},
        {"total", type number}
    },
    Tabla = Table.FromRecords(Datos, List.Transform(Tipos, each _{0}), MissingField.UseNull),
    Resultado = Table.TransformColumnTypes(Tabla, Tipos, "en-US")
in
    Resultado
```

### pbi_ventas_detalle
```powerquery
let
    Datos = Json.Document(Web.Contents("https://alquimiahomedeco-production-ce3f.up.railway.app/api/powerbi", [RelativePath = "detalle"]), 65001),
    Tipos = {
        {"detalle_id", Int64.Type},
        {"venta_id", Int64.Type},
        {"producto_id", Int64.Type},
        {"cantidad", type number},
        {"precio_unitario", type number},
        {"facturado", type number},
        {"costo_unitario", type number},
        {"costo", type number},
        {"ganancia", type number},
        {"tipo_costo", type text}
    },
    Tabla = Table.FromRecords(Datos, List.Transform(Tipos, each _{0}), MissingField.UseNull),
    Resultado = Table.TransformColumnTypes(Tabla, Tipos, "en-US")
in
    Resultado
```

### pbi_productos
```powerquery
let
    Datos = Json.Document(Web.Contents("https://alquimiahomedeco-production-ce3f.up.railway.app/api/powerbi", [RelativePath = "productos"]), 65001),
    Tipos = {
        {"producto_id", Int64.Type},
        {"codigo", type text},
        {"nombre", type text},
        {"categoria", type text},
        {"proveedor", type text},
        {"tamano", type text},
        {"situacion", type text},
        {"publicado_en_web", type text},
        {"precio_costo", type number},
        {"precio_efectivo", type number},
        {"precio_tarjeta", type number},
        {"precio_tarjeta_local", type number},
        {"stock", type number},
        {"stock_minimo", type number},
        {"stock_camion", type number},
        {"stock_a_costo", type number}
    },
    Tabla = Table.FromRecords(Datos, List.Transform(Tipos, each _{0}), MissingField.UseNull),
    Resultado = Table.TransformColumnTypes(Tabla, Tipos, "en-US")
in
    Resultado
```

### pbi_clientes
```powerquery
let
    Datos = Json.Document(Web.Contents("https://alquimiahomedeco-production-ce3f.up.railway.app/api/powerbi", [RelativePath = "clientes"]), 65001),
    Tipos = {
        {"cliente_id", Int64.Type},
        {"nombre", type text},
        {"tipo", type text}
    },
    Tabla = Table.FromRecords(Datos, List.Transform(Tipos, each _{0}), MissingField.UseNull),
    Resultado = Table.TransformColumnTypes(Tabla, Tipos, "en-US")
in
    Resultado
```

### pbi_cierres
```powerquery
let
    Datos = Json.Document(Web.Contents("https://alquimiahomedeco-production-ce3f.up.railway.app/api/powerbi", [RelativePath = "cierres"]), 65001),
    Tipos = {
        {"cierre_id", Int64.Type},
        {"fecha", type date},
        {"responsable", type text},
        {"sistema_efectivo", type number},
        {"sistema_tarjeta", type number},
        {"sistema_otros", type number},
        {"real_efectivo", type number},
        {"real_tarjeta", type number},
        {"diferencia", type number}
    },
    Tabla = Table.FromRecords(Datos, List.Transform(Tipos, each _{0}), MissingField.UseNull),
    Resultado = Table.TransformColumnTypes(Tabla, Tipos, "en-US")
in
    Resultado
```

### pbi_catalogo_web
```powerquery
let
    Datos = Json.Document(Web.Contents("https://alquimiahomedeco-production-ce3f.up.railway.app/api/powerbi", [RelativePath = "catalogo"]), 65001),
    Tipos = {
        {"evento_id", Int64.Type},
        {"producto_id", Int64.Type},
        {"tipo", type text},
        {"fecha", type date},
        {"hora", Int64.Type}
    },
    Tabla = Table.FromRecords(Datos, List.Transform(Tipos, each _{0}), MissingField.UseNull),
    Resultado = Table.TransformColumnTypes(Tabla, Tipos, "en-US")
in
    Resultado
```

## 3. Calendario
**Modelado → Nueva tabla**:

```dax
Calendario =
ADDCOLUMNS (
    CALENDAR ( DATE ( YEAR ( MIN ( pbi_ventas[fecha] ) ), 1, 1 ), DATE ( YEAR ( TODAY () ), 12, 31 ) ),
    "Año", YEAR ( [Date] ),
    "Mes", FORMAT ( [Date], "YYYY-MM" ),
    "Día", FORMAT ( [Date], "dddd" ),
    "Nro día", WEEKDAY ( [Date], 2 )
)
```

Después: clic derecho en la tabla → **Marcar como tabla de fechas** → columna `Date`.
Para que los días salgan en orden: columna `Día` → **Ordenar por columna** → `Nro día`.

## 4. Relaciones
En la vista **Modelo**, dejá exactamente estas (Power BI puede haber creado algunas; borrá las que no estén acá):

| Desde (varios) | Hacia (uno) |
|---|---|
| `pbi_ventas_detalle[venta_id]` | `pbi_ventas[venta_id]` |
| `pbi_ventas_detalle[producto_id]` | `pbi_productos[producto_id]` |
| `pbi_ventas[cliente_id]` | `pbi_clientes[cliente_id]` |
| `pbi_ventas[fecha]` | `Calendario[Date]` |
| `pbi_cierres[fecha]` | `Calendario[Date]` |
| `pbi_catalogo_web[producto_id]` | `pbi_productos[producto_id]` |
| `pbi_catalogo_web[fecha]` | `Calendario[Date]` |

Todas con dirección de filtro **Única**.

## 5. Medidas
**Modelado → Nueva medida**, una por vez. Si marca error en las comas, tu Power BI usa `;` como separador.

```dax
Facturado = CALCULATE ( SUM ( pbi_ventas_detalle[facturado] ), KEEPFILTERS ( pbi_ventas[estado] = "COBRADA" ) )
```
```dax
Costo = CALCULATE ( SUM ( pbi_ventas_detalle[costo] ), KEEPFILTERS ( pbi_ventas[estado] = "COBRADA" ) )
```
```dax
Ganancia = [Facturado] - [Costo]
```
```dax
Margen % = DIVIDE ( [Ganancia], [Facturado] )
```
```dax
Unidades = CALCULATE ( SUM ( pbi_ventas_detalle[cantidad] ), KEEPFILTERS ( pbi_ventas[estado] = "COBRADA" ) )
```
```dax
Ventas = CALCULATE ( DISTINCTCOUNT ( pbi_ventas_detalle[venta_id] ), KEEPFILTERS ( pbi_ventas[estado] = "COBRADA" ) )
```
```dax
Ticket promedio = DIVIDE ( [Facturado], [Ventas] )
```
```dax
Ganancia mes anterior = CALCULATE ( [Ganancia], DATEADD ( Calendario[Date], -1, MONTH ) )
```
```dax
Variación ganancia % = DIVIDE ( [Ganancia] - [Ganancia mes anterior], [Ganancia mes anterior] )
```
```dax
Por cobrar = CALCULATE ( SUM ( pbi_ventas[total] ), KEEPFILTERS ( pbi_ventas[estado] = "PENDIENTE" ) )
```
```dax
% con costo estimado = DIVIDE ( CALCULATE ( [Facturado], pbi_ventas_detalle[tipo_costo] = "Estimado" ), [Facturado] )
```
```dax
Stock a costo = CALCULATE ( SUM ( pbi_productos[stock_a_costo] ), pbi_productos[situacion] = "Activo" )
```
```dax
Consultas WhatsApp = CALCULATE ( COUNTROWS ( pbi_catalogo_web ), pbi_catalogo_web[tipo] = "whatsapp" )
```

## 6. Reportes para empezar
| Gráfico | Eje o filas | Valores |
|---|---|---|
| Evolución | `Calendario[Mes]` | Facturado, Ganancia |
| Más rentables | `pbi_productos[nombre]` | Ganancia, Margen %, Unidades |
| Por categoría o proveedor | `pbi_productos[categoria]` | Facturado, Ganancia |
| Por feria | `pbi_clientes[nombre]`, filtrando tipo = Feria | Facturado, Ganancia |
| Mejores días | `Calendario[Día]` | Facturado, Ventas |
| Medios de pago | `pbi_ventas[metodo_pago]` | Facturado |
| Se miran y no se venden | `pbi_productos[nombre]` | Consultas WhatsApp, Unidades |

## 7. Comprobar los números
Sin ningún filtro, **Facturado**, **Ganancia** y **Unidades** tienen que dar igual que **Reporte de Productos → Histórico** en la app.

Filtrando por fecha puede haber diferencias con las ventas hechas después de las 21: la app corta el día a las 21 (hora UTC) y Power BI a la medianoche de Argentina.

## Costo real y costo estimado
- **Real:** ventas hechas desde que se publicó este cambio. Se guarda el costo de ese momento.
- **Estimado:** ventas anteriores. Aquel costo no se guardó, así que se calcula con la proporción costo / precio que el producto tiene hoy. Es menos exacto si cambió el % de ganancia o hubo un precio especial.
