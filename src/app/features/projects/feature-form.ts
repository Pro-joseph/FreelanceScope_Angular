import { afterNextRender, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProjectService } from '../../core/services/project.service';
import { NotificationService } from '../../shared/services/notification.service';
import { of, switchMap } from 'rxjs';

@Component({
  selector: 'app-feature-form',
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './feature-form.html',
})
export class FeatureForm {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly projectService = inject(ProjectService);
  private readonly notify = inject(NotificationService);

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    description: [''],
    complexity: ['moyen' as 'simple' | 'moyen' | 'complexe'],
    hourly_rate: [0],
    total_hours: [0],
  });

  projectId = 0;
  featureId = 0;
  estimateId = 0;
  readonly isCreate = signal(false);
  readonly error = signal('');
  readonly title = computed(() => (this.isCreate() ? 'Ajouter une fonctionnalité' : 'Ajuster la fonctionnalité'));
  readonly submitLabel = computed(() => (this.isCreate() ? 'Créer' : 'Enregistrer'));

  constructor() {
    this.projectId = +this.route.snapshot.params['id'];
    const rawFeatureId = this.route.snapshot.params['featureId'];
    this.isCreate.set(!rawFeatureId || rawFeatureId === 'new');
    this.featureId = this.isCreate() ? 0 : +rawFeatureId;

    if (this.isCreate()) return;

    afterNextRender(() => {
      this.projectService.getFeature(this.featureId).subscribe({
        next: (feature) => {
          this.form.patchValue({
            name: feature.name,
            description: feature.description,
            complexity: feature.complexity,
          });
        },
        error: () => {
          this.error.set('Impossible de charger la fonctionnalité');
        },
      });
      this.projectService.getEstimate(this.featureId).subscribe({
        next: (estimate) => {
          this.estimateId = estimate.id;
          this.form.patchValue({
            hourly_rate: estimate.hourly_rate,
            total_hours: estimate.total_hours,
          });
        },
      });
    });
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.error.set('');

    const data = this.form.getRawValue();

    if (this.isCreate()) {
      this.projectService
        .createFeature(this.projectId, {
          name: data.name,
          description: data.description || undefined,
          complexity: data.complexity,
          hourly_rate: data.hourly_rate,
          total_hours: data.total_hours,
        } as unknown as Record<string, unknown> as never)
        .subscribe({
          next: () => {
            this.notify.success('Fonctionnalité créée');
            this.router.navigate(['/projects', this.projectId]);
          },
          error: (err) => {
            this.error.set(err.error?.message || 'Erreur lors de la création');
          },
        });
      return;
    }

    this.projectService
      .updateFeature(this.projectId, this.featureId, {
        name: data.name,
        description: data.description,
        complexity: data.complexity,
      })
      .pipe(
        switchMap(() => {
          if (!this.estimateId) return of(null);
          return this.projectService.updateEstimate(this.estimateId, {
            hourly_rate: data.hourly_rate,
            total_hours: data.total_hours,
          });
        }),
      )
      .subscribe({
        next: () => {
          this.notify.success('Fonctionnalité mise à jour');
          this.router.navigate(['/projects', this.projectId]);
        },
        error: (err) => {
          this.error.set(err.error?.message || 'Erreur lors de la mise à jour');
        },
      });
  }
}
