function getMeetingDisplayInfo(meeting) {
  let eventName = meeting.title;
  let attendeeFromTitle = null;

  if (meeting.title && meeting.title.includes(" between ")) {
    const parts = meeting.title.split(" between ");
    eventName = parts[0]?.trim() || meeting.title;
    if (parts[1] && parts[1].includes(" and ")) {
      const parties = parts[1].split(" and ");
      attendeeFromTitle = parties[1]?.trim() || null;
    }
  }

  const contactPerson = attendeeFromTitle || meeting.clientName || "Client";
  const company = meeting.clientCompany?.trim() || null;

  const headline = company || contactPerson;
  const subHeadline = company ? contactPerson : null;

  return { headline, subHeadline, eventName };
}

const testCases = [
  {
    title: "The Contractor Booking Engine between Mike Soriano and Thomas King",
    clientName: "Rommel Test Client",
    clientCompany: "Robots Helper Team"
  },
  {
    title: "The Contractor Booking Engine between Mike Soriano and micheal jackson",
    clientName: "Rommel Test Client",
    clientCompany: "Robots Helper Team"
  },
  {
    title: "The Solar Booking Engine between Mike Soriano and JAMES LEBRON",
    clientName: "Rommel Test Client",
    clientCompany: "Solar Tech Inc"
  },
  {
    title: "The Solar Booking Engine between Mike Soriano and BOB THOMAS",
    clientName: "BOB THOMAS",
    clientCompany: null
  },
  {
    title: "Automated Test Booking",
    clientName: "Rommel Test Client",
    clientCompany: "Robots Helper Team"
  }
];

testCases.forEach(tc => {
  console.log('INPUT:', tc);
  console.log('OUTPUT:', getMeetingDisplayInfo(tc));
  console.log('---');
});
