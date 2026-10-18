//! Double-precision semantic coordinates; conversion to screen floats happens at paint only.
pub fn globe(
    longitude: f64,
    latitude: f64,
    center_longitude: f64,
    center_latitude: f64,
) -> Option<[f64; 2]> {
    if ![longitude, latitude, center_longitude, center_latitude]
        .iter()
        .all(|v| v.is_finite())
        || !(-180.0..=180.0).contains(&longitude)
        || !(-90.0..=90.0).contains(&latitude)
        || !(-90.0..=90.0).contains(&center_latitude)
    {
        return None;
    }
    let lon = (longitude - center_longitude).to_radians();
    let lat = latitude.to_radians();
    let center = center_latitude.to_radians();
    let depth = center.sin() * lat.sin() + center.cos() * lat.cos() * lon.cos();
    if depth < 0.0 {
        return None;
    }
    Some([
        lat.cos() * lon.sin(),
        center.cos() * lat.sin() - center.sin() * lat.cos() * lon.cos(),
    ])
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn dateline_rebase_and_hidden_hemisphere() {
        assert!(globe(-179.0, 0.0, 179.0, 0.0).unwrap()[0].abs() < 0.04);
        assert!(globe(180.0, 0.0, 0.0, 0.0).is_none());
        assert!(globe(0.0, 90.0, 0.0, 90.0).unwrap()[1].abs() < 1e-12);
        assert!(globe(0.0, 91.0, 0.0, 0.0).is_none());
    }
}
