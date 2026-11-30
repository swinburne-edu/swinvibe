import { defineModule } from '@directus/extensions-sdk';
import IssueBuilder from './issue-builder.vue';

export default defineModule({
  id: 'issue-builder',
  name: 'Dựng số báo',
  icon: 'dashboard_customize',
  routes: [
    { path: '', component: IssueBuilder },
    { path: ':id', component: IssueBuilder, props: true },
  ],
});
