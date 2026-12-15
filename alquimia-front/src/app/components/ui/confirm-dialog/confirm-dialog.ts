import { ChangeDetectorRef, Component, HostListener, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ConfirmService, ConfirmOptions } from '../../../services/confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './confirm-dialog.html'
})
export class ConfirmDialogComponent implements OnInit {
  private confirmService = inject(ConfirmService);
  private cd = inject(ChangeDetectorRef); // la app no usa zone.js: hay que avisar que cambió la vista
  
  isOpen = false;
  textoEscrito = '';
  options!: ConfirmOptions & { resolve: Function };

  ngOnInit() {
    this.confirmService.confirmState$.subscribe((opts) => {
      this.options = opts;
      this.textoEscrito = '';
      this.isOpen = true;
      this.cd.markForCheck();
    });
  }

  get puedeConfirmar(): boolean {
    const req = this.options?.requireText;
    return !req || this.textoEscrito.trim().toUpperCase() === req.toUpperCase();
  }

  @HostListener('document:keydown.escape')
  alEscape() {
    if (this.isOpen) this.respond(false);
  }

  respond(result: boolean) {
    if (result && !this.puedeConfirmar) return;
    this.isOpen = false;
    this.cd.markForCheck();
    setTimeout(() => {
      if (this.options && this.options.resolve) {
        this.options.resolve(result);
      }
    }, 200); // Pequeño delay para la animación de cierre
  }
}