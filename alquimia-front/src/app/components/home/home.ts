import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Title, Meta } from '@angular/platform-browser';
import { ProductoService } from '../../services/producto.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './home.html'
})
export class HomeComponent implements OnInit {
  private title = inject(Title);
  private meta = inject(Meta);
  private productoService = inject(ProductoService);

  /** Hasta 4 productos con foto y stock, de categorías distintas y los más nuevos primero */
  destacados = signal<any[]>([]);

  ngOnInit() {
    this.title.setTitle('Alquimia Home Deco | La esencia de tu casa');
    this.meta.updateTag({ name: 'description', content: 'Encontrá fragancias y textiles que llenan tu hogar de calidez, armonía y estilo. Entregas programadas en Rosario y Funes.' });
    
    this.meta.updateTag({ property: 'og:title', content: 'Alquimia Home Deco | La esencia de tu casa' });
    this.meta.updateTag({ property: 'og:description', content: 'Encontrá fragancias y textiles que llenan tu hogar de calidez, armonía y estilo. Entregas programadas en Rosario y Funes.' });
    
    // URL de Vercel aplicada acá:
    this.meta.updateTag({ property: 'og:image', content: 'https://alquimia-home-deco.vercel.app/assets/images/hero_house.jpg' });
    this.meta.updateTag({ property: 'og:url', content: 'https://alquimia-home-deco.vercel.app/' });
    
    this.meta.updateTag({ property: 'twitter:card', content: 'summary_large_image' });

    this.cargarDestacados();
  }

  private cargarDestacados() {
    this.productoService.getPublicCatalog().subscribe({
      next: (res: any) => {
        const lista: any[] = Array.isArray(res) ? res : (res?.data ?? []);
        const candidatos = lista
          .filter(p => p.imagenUrl && p.disponible)
          .sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
        const elegidos: any[] = [];
        const categorias = new Set<string>();
        const grupos = new Set<string>();
        // Primero uno por categoría (variedad); después se completa con los que siguen
        for (const p of candidatos) {
          if (elegidos.length === 4) break;
          if (categorias.has(p.categoria) || (p.grupo_variante && grupos.has(p.grupo_variante))) continue;
          elegidos.push(p); categorias.add(p.categoria); if (p.grupo_variante) grupos.add(p.grupo_variante);
        }
        for (const p of candidatos) {
          if (elegidos.length === 4) break;
          if (!elegidos.includes(p) && !(p.grupo_variante && grupos.has(p.grupo_variante))) { elegidos.push(p); if (p.grupo_variante) grupos.add(p.grupo_variante); }
        }
        this.destacados.set(elegidos);
      },
      error: () => this.destacados.set([]) // si falla, la sección simplemente no aparece
    });
  }
}