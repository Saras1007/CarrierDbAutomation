import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Environment { id: string; label: string; }
export interface Company { id: string; displayName: string; }
export interface SpecialService { id: string; displayName: string; systemName: string; }
export interface ConnectRequest { environmentId: string; username: string; password: string; }
export interface CarrierSettingsPayload {
  enableRateShop: boolean;
  enableCustomTrackingNumber: boolean;
  enableCustomRates: boolean;
  enableInternational: boolean;
  enableTracking: boolean;
  enableSpotQuote: boolean;
  enableFreightAudit: boolean;
  enabelShipmentCancel: boolean;
  enableAccounts: boolean;
  trackingUrl?: string;
}

export interface ServiceLevelPayload {
  displayName: string;
  description?: string;
  systemCode: string;
  carrierReference: string;
  serviceLevelType: string;
  default: boolean;
}

export interface CreateCarrierPayload {
  displayName: string;
  systemName: string;
  description?: string;
  scac?: string;
  website?: string;
  logoUrl?: string;
  accountForm: string;
  carrierType: string;
  defaultLabelType?: string;
  carrierSettings?: CarrierSettingsPayload;
  companyIds: string[];
  specialServices: string[];
}

export interface AddServiceLevelsRequest {
  environmentId: string;
  username: string;
  password: string;
  carrierId: string;
  serviceLevels: ServiceLevelPayload[];
}

/** Step 3: Tms_EntityForm */
export interface EntityFormFieldPayload {
  systemName: string;
  displayName: string;
  description?: string;
  dataType: string;
  fieldType: 'input' | 'password' | 'dropdown';
  required: boolean;
  placeholder?: string;
  groupName?: string;
  defaultValue?: string;
  displayOrder: number;
  active: boolean;
}

export interface EntityFormPayload {
  name: string;
  systemName: string;
  description?: string;
  formFields: EntityFormFieldPayload[];
}

export interface CheckEntityFormRequest {
  environmentId: string;
  username: string;
  password: string;
  systemName: string;
}

export interface CreateEntityFormRequest {
  environmentId: string;
  username: string;
  password: string;
  payload: EntityFormPayload;
}

@Injectable({ providedIn: 'root' })
export class CarrierApiService {
  private api = environment.apiUrl;

  constructor(private http: HttpClient) {}

  getEnvironments(): Observable<{ environments: Environment[]; defaults: unknown }> {
    return this.http.get<{ environments: Environment[]; defaults: unknown }>(`${this.api}/environments`);
  }

  connect(req: ConnectRequest): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.api}/connect`, req);
  }

  getCompanies(req: ConnectRequest): Observable<{ companies: Company[] }> {
    return this.http.post<{ companies: Company[] }>(`${this.api}/companies`, req);
  }

  getSpecialServices(req: ConnectRequest): Observable<{ specialServices: SpecialService[] }> {
    return this.http.post<{ specialServices: SpecialService[] }>(`${this.api}/special-services`, req);
  }

  createCarrier(environmentId: string, username: string, password: string, payload: CreateCarrierPayload): Observable<{ carrierId: string }> {
    return this.http.post<{ carrierId: string }>(`${this.api}/carriers`, { environmentId, username, password, payload });
  }

  addServiceLevels(req: AddServiceLevelsRequest): Observable<{ carrierId: string; insertedCount: number }> {
    return this.http.post<{ carrierId: string; insertedCount: number }>(`${this.api}/carriers/service-levels`, req);
  }

  migratePreview(environmentId: string, username: string, password: string, carrierId: string): Observable<{ carrier: { displayName: string; scac?: string }; serviceLevelsCount: number }> {
    return this.http.post<{ carrier: { displayName: string; scac?: string }; serviceLevelsCount: number }>(`${this.api}/migrate/preview`, { environmentId, username, password, carrierId });
  }

  migrate(req: {
    sourceEnvironmentId: string; sourceUsername: string; sourcePassword: string;
    targetEnvironmentId?: string; targetEnvironmentIds?: string[];
    targetUsername: string; targetPassword: string;
    carrierId: string; companyIds?: string[];
  }): Observable<{ results?: { targetEnvironmentId: string; carrierId?: string; success: boolean; result?: { carrierId: string; serviceLevelsCount: number }; error?: string }[]; summary?: { total: number; success: number; failed: number }; carrierId?: string; serviceLevelsCount?: number }> {
    return this.http.post<{ results?: { targetEnvironmentId: string; carrierId?: string; success: boolean; result?: { carrierId: string; serviceLevelsCount: number }; error?: string }[]; summary?: { total: number; success: number; failed: number }; carrierId?: string; serviceLevelsCount?: number }>(`${this.api}/migrate`, req);
  }

  checkEntityForm(req: CheckEntityFormRequest): Observable<{ exists: boolean }> {
    return this.http.post<{ exists: boolean }>(`${this.api}/entity-forms/check`, req);
  }

  createEntityForm(req: CreateEntityFormRequest): Observable<{ entityFormId: string }> {
    return this.http.post<{ entityFormId: string }>(`${this.api}/entity-forms`, req);
  }
}
