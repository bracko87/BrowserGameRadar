// Presentation only: keep ISO values in SQL, form attributes and provider payloads.
export function displayDate(value:string|null|undefined):string{
 const text=value??"";
 const m=/^(\d{4})-(\d{2})-(\d{2})(?=$|T| )/.exec(text);
 return m?m[3]+"."+m[2]+"."+m[1]:text;
}
export function displayTimestamp(value:string|null|undefined):string{
 const text=value??"";
 const m=/^\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})/.exec(text);
 return m?displayDate(text)+" "+m[1]:displayDate(text);
}
