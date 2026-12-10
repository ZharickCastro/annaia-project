import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SesionService } from './sesion.service';

export const sesionGuard: CanActivateFn = () =>
  inject(SesionService).haySesion() || inject(Router).createUrlTree(['/ingreso']);

export const docenteGuard: CanActivateFn = () =>
  inject(SesionService).esDocente() || inject(Router).createUrlTree(['/inicio']);
