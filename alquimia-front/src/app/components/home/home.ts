import { Component, OnInit, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Title, Meta } from '@angular/platform-browser';
import { TiendaService } from '../../services/tienda.service';
import { aTarjeta } from '../../utils/tienda';
import { FotoDirective } from '../tienda/foto.directive';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink, FotoDirective],
  templateUrl: './home.html'
})
export class HomeComponent implements OnInit {
  private title = inject(Title);
  private meta = inject(Meta);
  private tienda = inject(TiendaService);

  /** Hasta 4 productos con foto y stock, de categorías distintas y los más nuevos primero */
  destacados = computed(() => {
    const candidatos = this.tienda.productos()
      .filter(p => p.fotos.length && p.disponible)
      .sort((a, b) => b.id - a.id);
    const categorias = new Set<string>();
    // Primero uno por categoría (variedad); después se completa con los que siguen
    const variados = candidatos.filter(p => !categorias.has(p.categoria) && categorias.add(p.categoria));
    return [...new Set([...variados, ...candidatos])].slice(0, 4).map(p => aTarjeta(p)!);
  });

  ngOnInit() {
    this.title.setTitle('Alquimia Home Deco | La esencia de tu casa');
    this.meta.updateTag({ name: 'description', content: 'Encontrá fragancias y textiles que llenan tu hogar de calidez, armonía y estilo. Entregas programadas en Rosario y Funes.' });
    
    this.meta.updateTag({ property: 'og:title', content: 'Alquimia Home Deco | La esencia de tu casa' });
    this.meta.updateTag({ property: 'og:description', content: 'Encontrá fragancias y textiles que llenan tu hogar de calidez, armonía y estilo. Entregas programadas en Rosario y Funes.' });
    
    // URL de Vercel aplicada acá:
    this.meta.updateTag({ property: 'og:image', content: 'https://alquimia-home-deco.vercel.app/assets/images/hero_house.jpg' });
    this.meta.updateTag({ property: 'og:url', content: 'https://alquimia-home-deco.vercel.app/' });
    
    this.meta.updateTag({ property: 'twitter:card', content: 'summary_large_image' });
  }
}
