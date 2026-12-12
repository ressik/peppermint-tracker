const suffix = ', West Jordan, UT 84081';

export function streetAddress(address: string) {
  return address.trim().replace(/,\s*West Jordan,\s*UT\s+84081$/i, '').trim();
}

export async function postLocation(isSteal: boolean, input: string) {
  if (!isSteal) return { isSteal, address: '', latitude: null, longitude: null };

  return (await lookupAddress(input)).location;
}

export async function lookupAddress(input: string) {
  const street = streetAddress(input);
  if (!street) throw new Error('Enter a street address for this steal.');
  const address = street + suffix;
  const params = new URLSearchParams({ q: address, format: 'json', limit: '1', addressdetails: '1', countrycodes: 'us' });
  let match;
  try {
    const response = await fetch('https://nominatim.openstreetmap.org/search?' + params);
    if (!response.ok) throw new Error();
    [match] = await response.json();
  } catch {
    throw new Error('Could not look up the address. Please try again.');
  }
  const latitude = Number.parseFloat(match?.lat);
  const longitude = Number.parseFloat(match?.lon);
  if (!(Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)) {
    throw new Error('Enter a valid street address in West Jordan.');
  }
  const details = match.address;
  const house = details?.house_number;
  const road = details?.road;
  const city = details?.city ?? details?.town;
  const suggestedStreet = house && road ? `${house} ${road}` : '';
  const suggestion = suggestedStreet && suggestedStreet.length <= 250 &&
    (!city || city === 'West Jordan') && (!details.postcode || details.postcode === '84081')
    ? suggestedStreet + suffix : null;
  return {
    location: { isSteal: true, address, latitude, longitude },
    suggestion,
    description: match.display_name as string | undefined,
  };
}
