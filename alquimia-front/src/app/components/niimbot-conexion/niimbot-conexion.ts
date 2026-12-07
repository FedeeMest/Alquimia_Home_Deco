import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NiimbotService } from '../../services/niimbot.service';

/** Estado de la impresora, botones para conectarla y último error. */
@Component({
  selector: 'app-niimbot-conexion',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './niimbot-conexion.html',
})
export class NiimbotConexionComponent {
  niimbot = inject(NiimbotService);

  constructor() {
    if (!this.niimbot.ocupada()) this.niimbot.error.set('');
    this.niimbot.precargar();
  }
}
