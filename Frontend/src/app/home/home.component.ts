import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink],
  template: `
    <h1>Get Started</h1>
    <p class="subtitle">Welcome to the Carrier DB Tool. Create new carriers or migrate existing carriers between environments.</p>
    <h2>Introduction</h2>
    <p>This tool helps you add carriers to your TMS and copy carriers between databases (e.g. dev → qa) without manual database edits.</p>
    <h2>Choose an operation</h2>
    <div class="home-cards">
      <a routerLink="/create" class="card">
        <h2>Create New</h2>
        <p>Add a new carrier to an environment. Fill the form and submit to insert into Tms_Carrier and Tms_CarrierServiceLevel.</p>
      </a>
      <a routerLink="/migrate" class="card">
        <h2>Migration</h2>
        <p>Copy an existing carrier from one database to another (e.g. dev → qa). Provide the carrier _id and source/target environments.</p>
      </a>
    </div>
  `
})
export class HomeComponent {}
