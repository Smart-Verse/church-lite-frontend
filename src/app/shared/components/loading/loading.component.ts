
import { Component, Input, inject } from '@angular/core';
import { TranslateService } from '../../services/translate/translate.service';

@Component({
    selector: 'app-loading',
    imports: [],
    templateUrl: './loading.component.html',
    styleUrl: './loading.component.scss'
})
export class LoadingComponent {
  readonly translate = inject(TranslateService);

  @Input() showLoading = false;
}
