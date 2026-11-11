const TITLES = {
  FORBIDDEN: 'Access Denied',
  NOT_PROVISIONED: 'Access Not Granted',
  DOWNLOAD_EXPIRED: 'Download Expired',
  DOWNLOAD_ALREADY_USED: 'Download Already Used',
  DOWNLOAD_REVOKED: 'Download No Longer Valid',
  FILE_TOO_LARGE: 'File Too Large',
  UNSUPPORTED_FILE_TYPE: 'File Type Not Allowed',
  CONFLICT: 'Already Exists',
  INVALID_REQUEST: 'Invalid Request',
  NETWORK: 'Connection Problem',
  RATE_LIMITED: 'Too Many Requests',
  DELETE_BLOCKED: 'Cannot Delete',
  TREE_TOO_LARGE: 'Too Many Items',
  UNAUTHENTICATED: 'Not Signed In',
};

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function errorTitle(error, subject = 'resource') {
  if (error?.code === 'NOT_FOUND') return `${cap(subject)} Not Found`;
  return TITLES[error?.code] || 'Something Went Wrong';
}

export function errorBody(error, subject = 'resource') {
  switch (error?.code) {
    case 'FORBIDDEN':
      return `You are authenticated, but you do not have permission to access this ${subject}.`;
    case 'NOT_FOUND':
      return `The requested ${subject} does not exist or is no longer available.`;
    case 'DOWNLOAD_EXPIRED':
      return 'This download request is no longer valid. Please request a new download.';
    default:
      return error?.message || 'An unexpected error occurred.';
  }
}
