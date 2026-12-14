import {Component, EventEmitter, Input, Output, ViewChild} from '@angular/core';
import {CommonModule} from "@angular/common";

import {FormsModule, NG_VALUE_ACCESSOR, ReactiveFormsModule} from "@angular/forms";
import {FloatLabelModule} from "primeng/floatlabel";
import {TooltipModule} from "primeng/tooltip";
import {AppControlValueAccessor} from "../../../interfaces/app-control-value";
import {FieldsService} from "../../../services/fields/fields.service";
import {AutoComplete, AutoCompleteModule} from "primeng/autocomplete";
import {CrudService} from "../../../services/crud/crud.service";
import {RequestData} from "../../../interfaces/request-data";
import {Observable, Subscription, map} from 'rxjs';
import {AutoFocusModule} from "primeng/autofocus";

@Component({
    selector: 'app-auto-complete',
    imports: [
        CommonModule,
        AutoCompleteModule,
        FormsModule,
        ReactiveFormsModule,
        FloatLabelModule,
        TooltipModule,
        AutoFocusModule
    ],
    providers: [
        CrudService,
        {
            provide: NG_VALUE_ACCESSOR,
            useExisting: AutoCompleteComponent,
            multi: true
        }
    ],
    templateUrl: './auto-complete.component.html',
    styleUrl: './auto-complete.component.scss'
})
export class AutoCompleteComponent extends AppControlValueAccessor{

  @ViewChild(AutoComplete) private autoComplete?: AutoComplete;

  @Input() optionLabel: string = "";
  @Input() route: string = "";
  @Input() defaultFilter: string = "";
  @Input() searchOptions?: (query: string) => Observable<unknown[]>;
  private searchRequest?: Subscription;
  private clearingFromModel = false;

  @Output() onSelectChange: EventEmitter<void> = new EventEmitter();

  public itens: any[] = [];

  constructor(
    private readonly fieldServiceInputText: FieldsService,
    private readonly crudService: CrudService
  ){
    super(fieldServiceInputText)
  }

  override writeValue(value: any): void {
    super.writeValue(value);
    if (value === null || value === undefined || value === '') {
      queueMicrotask(() => {
        if (this.value != null) return;
        this.clearingFromModel = true;
        try {
          this.autoComplete?.clear();
        } finally {
          this.clearingFromModel = false;
        }
      });
    }
  }

  updateFromView(value: unknown): void {
    if (!this.clearingFromModel) this.onChange(value);
  }

  onFilter(value: {query: string}): void {
    this.searchRequest?.unsubscribe();
    const options = this.searchOptions
      ? this.searchOptions(value.query)
      : this.crudService.onGetAll(this.route, this.onRequestData(value)).pipe(map(response => response.contents));
    this.searchRequest = options.subscribe({
      next: items => this.itens = items,
      error: () => this.itens = []
    });
  }

  ngOnDestroy(): void {
    this.searchRequest?.unsubscribe();
  }

  onRequestData(value: any): RequestData{
    let req = new RequestData();
    req.size = 5;
    req.offset = 0;
    var filter = "";
    if(value.query !== ""){
      filter = ` ${this.optionLabel} eq ${value.query}`
    }
    if(filter !== ""){
      req.filter = (this.defaultFilter !== "" ? this.defaultFilter + " and " : "") + filter;
    } else {
      req.filter = this.defaultFilter;
    }

    return req;
  }

  onSelected(){
    this.onSelectChange.emit();
  }
}
