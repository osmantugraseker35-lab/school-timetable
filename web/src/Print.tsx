/** Yazdırılacak kâğıtlar, her sayfada biri. Ekranda görünmez. */
export function PrintPictures({ urls }: { urls: string[] }) {
  return (
    <div className="kagitlar">
      {urls.map((url) => (
        <img key={url} src={url} alt="" />
      ))}
    </div>
  );
}
