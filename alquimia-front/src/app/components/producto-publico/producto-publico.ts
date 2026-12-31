import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  OnDestroy,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AvisosService } from '../../services/avisos.service';
import { CarritoService } from '../../services/carrito.service';
import { ConsultaService } from '../../services/consulta.service';
import { EventoService } from '../../services/evento.service';
import { PanelService } from '../../services/panel.service';
import { TiendaService } from '../../services/tienda.service';
import { fotoCloudinary } from '../../utils/foto';
import { aTarjeta, Opcion } from '../../utils/tienda';
import { ActivaALaVista } from '../tienda/activa-a-la-vista.directive';
import { Cantidad } from '../tienda/cantidad';
import { FotoDirective } from '../tienda/foto.directive';
import { IconoLupa } from '../tienda/icono-lupa';
import { PesosPipe } from '../tienda/pesos.pipe';
import { TarjetaProducto } from '../tienda/tarjeta-producto';

/** Cuánto agranda la lupa de la compu */
const AUMENTO = 2.6;

interface Lupa {
  foto: string;
  recuadro: Record<string, string>;
  imagen: Record<string, string>;
}

/** Ficha de un producto: /producto/62, o /producto/62?opcion=70 con un tamaño ya elegido */
@Component({
  selector: 'app-producto-publico',
  imports: [RouterLink, ActivaALaVista, Cantidad, FotoDirective, IconoLupa, PesosPipe, TarjetaProducto],
  templateUrl: './producto-publico.html',
  host: { class: 'tienda pagina' },
})
export class ProductoPublicoComponent implements OnDestroy {
  protected tienda = inject(TiendaService);
  protected carrito = inject(CarritoService);
  protected panel = inject(PanelService);
  protected consulta = inject(ConsultaService);
  private avisos = inject(AvisosService);
  private injector = inject(Injector);
  private ruta = inject(ActivatedRoute);

  private parametros = toSignal(this.ruta.paramMap, { requireSync: true });
  private consultaUrl = toSignal(this.ruta.queryParamMap, { requireSync: true });
  private galeria = viewChild<ElementRef<HTMLElement>>('galeria');
  private panelLupa = viewChild<ElementRef<HTMLElement>>('panelLupa');

  protected producto = computed(() => this.tienda.producto(this.parametros().get('id') ?? ''));
  private opcionUrl = computed(() => Number(this.consultaUrl().get('opcion')));

  /** Con varios tamaños no se elige ninguno por la persona: tiene que marcarlo ella */
  protected opcion = linkedSignal<Opcion | null>(() => {
    const o = this.producto()?.opciones ?? [];
    return o.length === 1 ? o[0] : (o.find((x) => x.id === this.opcionUrl()) ?? null);
  });
  protected cantidad = linkedSignal({ source: this.opcion, computation: () => 1 });
  protected foto = linkedSignal({ source: this.producto, computation: () => 0 });
  protected lupa = signal<Lupa | null>(null);
  protected copiado = signal('');

  /** Lo elegido o, si todavía no eligió, el tamaño más barato */
  protected precio = computed(() => this.opcion() ?? aTarjeta(this.producto()!)!);
  protected descripcion = computed(() => this.opcion()?.descripcion || this.producto()?.descripcion);
  /** Lo que todavía se puede sumar del tamaño elegido */
  protected libre = computed(() => {
    const o = this.opcion();
    return o ? o.stock - this.carrito.cantidadDe(o.id) : 0;
  });
  protected relacionados = computed(() => {
    const p = this.producto();
    const otros = this.tienda.productos().filter((x) => x.categoriaSlug === p?.categoriaSlug && (x.disponible || x === p));
    // Los que siguen al actual, así no salen siempre los mismos cuatro
    const i = p ? otros.indexOf(p) : -1;
    return [...otros.slice(i + 1), ...otros.slice(0, Math.max(0, i))].slice(0, 4).map((x) => aTarjeta(x)!);
  });

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    const eventos = inject(EventoService);
    document.body.classList.add('con-comprar');

    effect(() => {
      const p = this.producto();
      if (!p) return;
      const titulo = `${p.nombre} | Alquimia Home Deco`;
      const descripcion = p.descripcion || `${p.nombre} en Alquimia Home Deco. Consultá y hacé tu pedido por WhatsApp.`;
      title.setTitle(titulo);
      meta.updateTag({ name: 'description', content: descripcion });
      meta.updateTag({ property: 'og:title', content: titulo });
      meta.updateTag({ property: 'og:description', content: descripcion });
      if (p.fotos[0]) meta.updateTag({ property: 'og:image', content: fotoCloudinary(p.fotos[0], 1200) });
      meta.updateTag({ property: 'og:url', content: `https://alquimia-home-deco.vercel.app/producto/${p.id}` });
    });

    const id = computed(() => this.producto()?.id);
    effect(() => {
      const actual = id();
      if (actual) untracked(() => eventos.registrar(this.opcion()?.id ?? actual, 'vista'));
    });

    // Al elegir un tamaño se muestra su foto
    effect(() => {
      const foto = this.opcion()?.foto;
      const i = foto ? untracked(() => this.producto()!.fotos.indexOf(foto)) : -1;
      if (i >= 0) afterNextRender(() => this.verFoto(i), { injector: this.injector });
    });
  }

  ngOnDestroy(): void {
    document.body.classList.remove('con-comprar');
  }

  protected agregar(): void {
    const o = this.opcion();
    if (!o) return;
    const n = this.cantidad();
    this.carrito.agregar(o, n);
    this.cantidad.set(1);
    this.avisos.mostrar(n > 1 ? `Agregaste ${n} a tu carrito` : 'Agregado a tu carrito', {
      texto: 'Ver carrito',
      hacer: () => this.panel.abrir('carrito'),
    });
  }

  protected alDeslizar(): void {
    const g = this.galeria()?.nativeElement;
    if (g) this.foto.set(Math.round(g.scrollLeft / g.clientWidth));
  }

  protected verFoto(i: number): void {
    const g = this.galeria()?.nativeElement;
    g?.scrollTo({ left: g.clientWidth * i, behavior: 'smooth' });
  }

  protected ampliar(): void {
    const p = this.producto();
    if (!p?.fotos.length) return;
    this.lupa.set(null);
    this.panel.abrir(`visor:${p.id}:${this.foto()}`);
  }

  /** Lupa de la compu: el recuadro sobre la foto marca lo que se ve ampliado al costado */
  protected moverLupa(e: PointerEvent): void {
    const g = this.galeria()?.nativeElement;
    const panel = this.panelLupa()?.nativeElement;
    const foto = this.producto()?.fotos[this.foto()];
    if (!g || !panel || !foto || e.pointerType !== 'mouse' || innerWidth < 760) return;
    const r = g.getBoundingClientRect();
    const ancho = panel.offsetWidth * AUMENTO;
    const alto = (ancho * r.height) / r.width;
    const w = r.width / AUMENTO;
    const h = (r.height * panel.offsetHeight) / alto;
    const x = Math.max(0, Math.min(r.width - w, e.clientX - r.left - w / 2));
    const y = Math.max(0, Math.min(r.height - h, e.clientY - r.top - h / 2));
    this.lupa.set({
      foto,
      recuadro: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` },
      imagen: { width: `${ancho}px`, height: `${alto}px`, left: `${(-x / r.width) * ancho}px`, top: `${(-y / r.height) * alto}px` },
    });
  }

  protected async copiarLink(): Promise<void> {
    const p = this.producto()!;
    const o = this.opcion();
    try {
      await navigator.clipboard.writeText(`${location.origin}/producto/${p.id}${o && p.opciones.length > 1 ? `?opcion=${o.id}` : ''}`);
      this.copiado.set('Link copiado');
    } catch {
      this.copiado.set('No se pudo copiar');
    }
    setTimeout(() => this.copiado.set(''), 1800);
  }
}
