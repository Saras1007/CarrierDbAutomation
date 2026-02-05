import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CarrierApiService, Environment, Company, SpecialService, CreateCarrierPayload, CarrierSettingsPayload, ServiceLevelPayload, EntityFormFieldPayload, EntityFormPayload } from '../services/carrier-api.service';

@Component({
  selector: 'app-create',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './create.component.html',
  styleUrls: ['./create.component.css']
})
export class CreateComponent implements OnInit {
  environments: Environment[] = [];
  selectedEnv = '';
  username = '';
  password = '';
  connectMessage = '';
  connectError = false;
  showCarrierForm = false;
  companies: Company[] = [];
  specialServices: SpecialService[] = [];
  displayName = '';
  systemName = '';
  description = '';
  scac = '';
  website = '';
  logoUrl = '';
  accountForm = 'Tms.Carrier.GenericRate.Account';
  carrierType = 'LTL';
  defaultLabelType = 'PDF';
  carrierSettings: CarrierSettingsPayload = {
    enableRateShop: true,
    enableCustomTrackingNumber: true,
    enableCustomRates: true,
    enableInternational: false,
    enableTracking: false,
    enableSpotQuote: false,
    enableFreightAudit: false,
    enabelShipmentCancel: false,
    enableAccounts: true,
    trackingUrl: ''
  };
  selectedCompanyIds: string[] = [];
  selectedSpecialServiceSystemNames: string[] = [];
  resultMessage = '';
  resultError = false;
  submitDisabled = true;

  /** Loading states – disable buttons until response to avoid duplicate submit */
  connectLoading = false;
  step1Loading = false;
  step2Loading = false;

  /** Step 1 result: carrier _id to use in Step 2 */
  createdCarrierId = '';
  /** Step 2: Add Service Levels */
  step2CarrierId = '';
  serviceLevels: { displayName: string; description: string; systemCode: string; carrierReference: string; serviceLevelType: string; default: boolean }[] = [];
  newSlDisplayName = '';
  newSlDescription = '';
  newSlSystemCode = '';
  newSlCarrierReference = '';
  newSlServiceLevelType = 'LTL';
  newSlDefault = false;
  step2Message = '';
  step2Error = false;
  step2SubmitDisabled = false;

  /** Which step panel is shown (1 = Create Carrier, 2 = Service Levels, 3 = Entity Form). One panel at a time. */
  activeStepIndex: 1 | 2 | 3 = 1;

  /** Step 3 (optional): Tms_EntityForm – check by AccountForm (SystemName) */
  step3EntityFormExists: boolean | null = null; // null = not checked, true = exists (skip), false = show create form
  step3CheckLoading = false;
  step3CreateLoading = false;
  step3Message = '';
  step3Error = false;
  entityFormName = '';
  entityFormSystemName = ''; // default from accountForm
  entityFormDescription = '';
  entityFormFields: { systemName: string; displayName: string; description: string; dataType: string; fieldType: 'input' | 'password' | 'dropdown'; required: boolean; placeholder: string; defaultValue: string; displayOrder: number; active: boolean }[] = [];
  newEfSystemName = '';
  newEfDisplayName = '';
  newEfDescription = '';
  newEfDataType = 'string';
  newEfFieldType: 'input' | 'password' | 'dropdown' = 'input';
  newEfRequired = false;
  newEfPlaceholder = '';
  newEfDefaultValue = '';
  newEfDisplayOrder = 1;
  newEfActive = true;

  constructor(private api: CarrierApiService) {}

  /** Switch to step panel (1, 2, or 3). Can go back to completed steps. */
  goToStep(step: 1 | 2 | 3): void {
    if (step === 1) this.activeStepIndex = 1;
    else if (step === 2 && this.createdCarrierId) this.activeStepIndex = 2;
    else if (step === 3 && this.createdCarrierId) this.activeStepIndex = 3;
  }

  /** Whether a step is completed so user can click to go back */
  isStepCompleted(step: 1 | 2 | 3): boolean {
    if (step === 1) return !!this.createdCarrierId;
    if (step === 2) return !!(this.step2Message && !this.step2Error);
    if (step === 3) return this.step3EntityFormExists === true || !!(this.step3Message && !this.step3Error);
    return false;
  }

  ngOnInit(): void {
    this.api.getEnvironments().subscribe({
      next: (res) => { this.environments = res.environments || []; },
      error: () => { this.environments = []; }
    });
  }

  connect(): void {
    this.connectMessage = '';
    this.connectError = false;
    if (!this.selectedEnv || !this.username || !this.password) {
      this.connectMessage = 'Please select environment and enter username & password.';
      this.connectError = true;
      return;
    }
    this.connectLoading = true;
    const req = { environmentId: this.selectedEnv, username: this.username, password: this.password };
    this.api.connect(req).subscribe({
      next: () => {
        this.connectLoading = false;
        this.connectMessage = 'Connected.';
        this.showCarrierForm = true;
        this.submitDisabled = false;
        this.loadCompaniesAndSpecialServices();
      },
      error: (err) => {
        this.connectLoading = false;
        this.connectMessage = err.error?.error || err.message || 'Connection failed';
        this.connectError = true;
      }
    });
  }

  private loadCompaniesAndSpecialServices(): void {
    const req = { environmentId: this.selectedEnv, username: this.username, password: this.password };
    this.api.getCompanies(req).subscribe({
      next: (res) => { this.companies = res.companies || []; },
      error: () => { this.companies = []; }
    });
    this.api.getSpecialServices(req).subscribe({
      next: (res) => { this.specialServices = res.specialServices || []; },
      error: () => { this.specialServices = []; }
    });
  }

  toggleCompany(id: string): void {
    const i = this.selectedCompanyIds.indexOf(id);
    if (i >= 0) this.selectedCompanyIds.splice(i, 1);
    else this.selectedCompanyIds.push(id);
  }

  toggleSpecialService(systemName: string): void {
    const i = this.selectedSpecialServiceSystemNames.indexOf(systemName);
    if (i >= 0) this.selectedSpecialServiceSystemNames.splice(i, 1);
    else this.selectedSpecialServiceSystemNames.push(systemName);
  }

  addServiceLevel(): void {
    const displayName = this.newSlDisplayName.trim();
    if (!displayName) return;
    const systemCode = this.newSlSystemCode.trim() || displayName;
    const carrierRef = this.newSlCarrierReference.trim() || systemCode;
    this.serviceLevels.push({
      displayName,
      description: this.newSlDescription.trim() || displayName,
      systemCode,
      carrierReference: carrierRef,
      serviceLevelType: this.newSlServiceLevelType || 'LTL',
      default: this.newSlDefault
    });
    this.newSlDisplayName = '';
    this.newSlDescription = '';
    this.newSlSystemCode = '';
    this.newSlCarrierReference = '';
    this.newSlDefault = false;
  }

  removeServiceLevel(i: number): void {
    this.serviceLevels.splice(i, 1);
  }

  /** Step 1: Create carrier in Tms_Carrier only; returns _id */
  submit(): void {
    this.resultMessage = '';
    this.resultError = false;
    if (!this.displayName.trim()) {
      this.resultMessage = 'Please enter Display Name.';
      this.resultError = true;
      return;
    }
    if (!this.systemName.trim()) {
      this.resultMessage = 'Please enter System Name.';
      this.resultError = true;
      return;
    }
    if (!this.accountForm.trim()) {
      this.resultMessage = 'Please enter Metadata Account Form.';
      this.resultError = true;
      return;
    }
    const payload: CreateCarrierPayload = {
      displayName: this.displayName.trim(),
      systemName: this.systemName.trim(),
      description: this.description.trim() || this.displayName.trim(),
      scac: this.scac.trim(),
      website: this.website.trim() || undefined,
      logoUrl: this.logoUrl.trim() || undefined,
      accountForm: this.accountForm.trim(),
      carrierType: this.carrierType,
      defaultLabelType: this.defaultLabelType || undefined,
      carrierSettings: {
        enableRateShop: this.carrierSettings.enableRateShop,
        enableCustomTrackingNumber: this.carrierSettings.enableCustomTrackingNumber,
        enableCustomRates: this.carrierSettings.enableCustomRates,
        enableInternational: this.carrierSettings.enableInternational,
        enableTracking: this.carrierSettings.enableTracking,
        enableSpotQuote: this.carrierSettings.enableSpotQuote,
        enableFreightAudit: this.carrierSettings.enableFreightAudit,
        enabelShipmentCancel: this.carrierSettings.enabelShipmentCancel,
        enableAccounts: this.carrierSettings.enableAccounts,
        trackingUrl: this.carrierSettings.trackingUrl?.trim() || undefined
      },
      companyIds: this.selectedCompanyIds,
      specialServices: this.selectedSpecialServiceSystemNames
    };
    this.step1Loading = true;
    this.api.createCarrier(this.selectedEnv, this.username, this.password, payload).subscribe({
      next: (res) => {
        this.step1Loading = false;
        this.createdCarrierId = res.carrierId;
        this.step2CarrierId = res.carrierId;
        this.resultMessage = `Step 1 done. Carrier _id: ${res.carrierId}.`;
        this.resultError = false;
        this.activeStepIndex = 2;
      },
      error: (err) => {
        this.step1Loading = false;
        this.resultMessage = err.error?.error || err.message || 'Create failed';
        this.resultError = true;
      }
    });
  }

  /** Step 2: Add service levels to Tms_CarrierServiceLevel using carrier _id */
  submitStep2(): void {
    this.step2Message = '';
    this.step2Error = false;
    const carrierId = this.step2CarrierId.trim();
    if (!carrierId) {
      this.step2Message = 'Please enter or paste the carrier _id from Step 1.';
      this.step2Error = true;
      return;
    }
    if (this.serviceLevels.length === 0) {
      this.step2Message = 'Please add at least one service level.';
      this.step2Error = true;
      return;
    }
    const invalid = this.serviceLevels.find(s => !s.displayName.trim() || !s.systemCode.trim() || !s.carrierReference.trim());
    if (invalid) {
      this.step2Message = 'Each service level must have Display Name, System Code and Carrier Reference.';
      this.step2Error = true;
      return;
    }
    const serviceLevels: ServiceLevelPayload[] = this.serviceLevels.map(s => ({
      displayName: s.displayName.trim(),
      description: s.description?.trim() || s.displayName.trim(),
      systemCode: s.systemCode.trim(),
      carrierReference: s.carrierReference.trim(),
      serviceLevelType: s.serviceLevelType || 'LTL',
      default: s.default
    }));
    this.step2Loading = true;
    this.api.addServiceLevels({
      environmentId: this.selectedEnv,
      username: this.username,
      password: this.password,
      carrierId,
      serviceLevels
    }).subscribe({
      next: (res) => {
        this.step2Loading = false;
        this.step2Message = `Step 2 done. Inserted ${res.insertedCount} service level(s) for carrier ${res.carrierId}.`;
        this.step2Error = false;
        this.activeStepIndex = 3;
      },
      error: (err) => {
        this.step2Loading = false;
        this.step2Message = err.error?.error || err.message || 'Add service levels failed';
        this.step2Error = true;
      }
    });
  }

  /** Step 3: Check if Tms_EntityForm exists for AccountForm (SystemName) */
  checkEntityForm(): void {
    const systemName = (this.accountForm || this.entityFormSystemName || '').trim();
    if (!systemName) {
      this.step3Message = 'Enter Metadata – Account Form in Step 1 first, or enter System Name below.';
      this.step3Error = true;
      return;
    }
    if (!this.selectedEnv || !this.username || !this.password) {
      this.step3Message = 'Connection required. Connect in the first step.';
      this.step3Error = true;
      return;
    }
    this.step3Message = '';
    this.step3Error = false;
    this.step3CheckLoading = true;
    this.api.checkEntityForm({
      environmentId: this.selectedEnv,
      username: this.username,
      password: this.password,
      systemName
    }).subscribe({
      next: (res) => {
        this.step3CheckLoading = false;
        this.step3EntityFormExists = res.exists;
        if (!res.exists) {
          this.entityFormSystemName = systemName;
          this.entityFormName = this.displayName ? `${this.displayName.trim()} account` : '';
        }
      },
      error: (err) => {
        this.step3CheckLoading = false;
        this.step3Message = err.error?.error || err.message || 'Check failed';
        this.step3Error = true;
      }
    });
  }

  addEntityFormField(): void {
    const systemName = this.newEfSystemName.trim();
    const displayName = this.newEfDisplayName.trim();
    if (!systemName || !displayName) return;
    const nextOrder = this.entityFormFields.length ? Math.max(...this.entityFormFields.map(f => f.displayOrder), 0) + 1 : 1;
    this.entityFormFields.push({
      systemName,
      displayName,
      description: this.newEfDescription.trim(),
      dataType: this.newEfDataType,
      fieldType: this.newEfFieldType,
      required: this.newEfRequired,
      placeholder: this.newEfPlaceholder.trim(),
      defaultValue: this.newEfDefaultValue.trim(),
      displayOrder: this.newEfDisplayOrder || nextOrder,
      active: this.newEfActive
    });
    this.newEfSystemName = '';
    this.newEfDisplayName = '';
    this.newEfDescription = '';
    this.newEfFieldType = 'input';
    this.newEfRequired = false;
    this.newEfPlaceholder = '';
    this.newEfDefaultValue = '';
    this.newEfDisplayOrder = nextOrder + 1;
    this.newEfActive = true;
  }

  removeEntityFormField(i: number): void {
    this.entityFormFields.splice(i, 1);
  }

  /** Step 3: Create Tms_EntityForm */
  submitStep3(): void {
    this.step3Message = '';
    this.step3Error = false;
    const name = this.entityFormName.trim();
    const systemName = this.entityFormSystemName.trim();
    if (!name || !systemName) {
      this.step3Message = 'Name and System Name are required.';
      this.step3Error = true;
      return;
    }
    const formFields: EntityFormFieldPayload[] = this.entityFormFields.map((f, idx) => ({
      systemName: f.systemName.trim(),
      displayName: f.displayName.trim(),
      description: f.description || undefined,
      dataType: f.dataType || 'string',
      fieldType: f.fieldType || 'input',
      required: f.required,
      placeholder: f.placeholder || undefined,
      groupName: undefined,
      defaultValue: f.defaultValue || undefined,
      displayOrder: f.displayOrder || idx + 1,
      active: f.active
    }));
    const payload: EntityFormPayload = { name, systemName, description: this.entityFormDescription.trim() || undefined, formFields };
    this.step3CreateLoading = true;
    this.api.createEntityForm({
      environmentId: this.selectedEnv,
      username: this.username,
      password: this.password,
      payload
    }).subscribe({
      next: (res) => {
        this.step3CreateLoading = false;
        this.step3Message = `Step 3 done. Entity form _id: ${res.entityFormId}.`;
        this.step3Error = false;
      },
      error: (err) => {
        this.step3CreateLoading = false;
        this.step3Message = err.error?.error || err.message || 'Create entity form failed';
        this.step3Error = true;
      }
    });
  }
}
