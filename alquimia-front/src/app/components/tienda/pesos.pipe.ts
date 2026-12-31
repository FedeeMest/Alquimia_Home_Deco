import { Pipe, PipeTransform } from '@angular/core';
import { pesos } from '../../utils/precio';

@Pipe({ name: 'pesos' })
export class PesosPipe implements PipeTransform {
  transform = pesos;
}
