export type DecoyServiceType = 'SSH' | 'HTTP' | 'Database';

export type DecoyOperationalStatus =
  | 'Online'
  | 'Degraded'
  | 'Offline'
  | 'Not Configured';

export interface DecoyConfigField {
  label: string;
  value: string;
}

export interface DecoyDeploymentInfo {
  containerName: string;
  image: string;
  hostNode: string;
}

export interface DecoyItem {
  id: string;
  name: string;
  serviceType: DecoyServiceType;
  status: DecoyOperationalStatus;
  port: number | null;
  uptime: string;
  deployment: DecoyDeploymentInfo;
  backendControlSupported: boolean;
  configFields: DecoyConfigField[];
}

export interface DecoySummaryCounts {
  total: number;
  online: number;
  unconfigured: number;
}
