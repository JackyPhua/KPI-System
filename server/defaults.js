function getDefaultBootstrap() {
  return {
    branding: { companyName: 'Impex Gemilang Sdn Bhd', adminName: 'Admin' },
    orgSettings: {
      departments: [],
      roles: [],
      zones: [],
      kpiPackages: [],
      kpiTargets: [],
    },
    employees: [],
    scoreEntries: [],
    idCounter: 100,
  };
}

module.exports = { getDefaultBootstrap };
