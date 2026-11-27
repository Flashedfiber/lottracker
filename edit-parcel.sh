#!/bin/bash
set -e
C="lottracker-pg"; U="lottracker"; D="lottracker"
sql() { docker exec -i "$C" psql -U "$U" -d "$D" -c "$1"; }
val() { docker exec -i "$C" psql -U "$U" -d "$D" -t -A -c "$1"; }
q="'"; esc() { printf '%s' "${1//$q/$q$q}"; }
num() { [[ "$1" =~ ^[0-9]+(\.[0-9]{1,2})?$ ]] || { echo "Invalid number."; exit 1; }; }
dt()  { [[ "$1" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "Use YYYY-MM-DD."; exit 1; }; }

echo "=== Lot Tracker Editor ==="
echo "  1) Edit a parcel (inbound)"
echo "  2) Edit a sale (outbound)"
read -p "Choose [1-2]: " MODE

if [ "$MODE" = "1" ]; then
  sql "SELECT gr_number, item_description, received_date::date, quantity_in, primary_unit, party_name, bill_number FROM parcels ORDER BY received_date DESC;"
  read -p "GR Number to edit: " GR
  ID=$(val "SELECT id FROM parcels WHERE gr_number='$(esc "$GR")';")
  [ -z "$ID" ] && { echo "No parcel '$GR'."; exit 1; }
  echo "  1) GR Number  2) Item  3) Quantity  4) Received Date  5) Party Name  6) Bill Number"
  read -p "Choose [1-6]: " CH
  read -p "New value: " NV
  case "$CH" in
    1) sql "UPDATE parcels SET gr_number='$(esc "$NV")' WHERE id='$ID';" ;;
    2) sql "UPDATE parcels SET item_description='$(esc "$NV")' WHERE id='$ID';" ;;
    3) num "$NV"; sql "UPDATE parcels SET quantity_in=$NV WHERE id='$ID';" ;;
    4) dt "$NV";  sql "UPDATE parcels SET received_date='$NV' WHERE id='$ID';" ;;
    5) sql "UPDATE parcels SET party_name='$(esc "$NV")' WHERE id='$ID';" ;;
    6) sql "UPDATE parcels SET bill_number='$(esc "$NV")' WHERE id='$ID';" ;;
    *) echo "Invalid choice."; exit 1 ;;
  esac
  sql "SELECT gr_number, item_description, received_date::date, quantity_in, primary_unit, party_name, bill_number FROM parcels WHERE id='$ID';"

elif [ "$MODE" = "2" ]; then
  sql "SELECT s.sale_code, s.buyer_ref, s.sold_date::date AS date, CASE WHEN s.voided_at IS NULL THEN 'Active' ELSE 'Voided' END AS status, string_agg(p.gr_number || ' x ' || trim_scale(o.quantity_sold)::text, ', ' ORDER BY p.gr_number) AS items FROM sales s JOIN outbound_entries o ON o.sale_id=s.id JOIN parcels p ON p.id=o.parcel_id GROUP BY s.id ORDER BY s.created_at DESC LIMIT 25;"
  read -p "Sale code to edit (e.g. S-00007): " SC
  SC=${SC^^}
  ID=$(val "SELECT id FROM sales WHERE sale_code='$(esc "$SC")';")
  [ -z "$ID" ] && { echo "No sale '$SC'."; exit 1; }
  echo "  1) Buyer/Ref  2) Sale Date  3) Sale Code  4) Quantity of one item"
  read -p "Choose [1-4]: " CH
  case "$CH" in
    1) read -p "New Buyer/Ref: " NV
       sql "UPDATE sales SET buyer_ref='$(esc "$NV")' WHERE id='$ID';" ;;
    2) read -p "New date (YYYY-MM-DD): " NV; dt "$NV"
       sql "UPDATE sales SET sold_date='$NV' WHERE id='$ID';" ;;
    3) read -p "New code: " NV; NV=${NV^^}
       sql "UPDATE sales SET sale_code='$(esc "$NV")' WHERE id='$ID';" ;;
    4) [ "$(val "SELECT voided_at IS NOT NULL FROM sales WHERE id='$ID';")" = "t" ] && { echo "Voided sale: quantities locked."; exit 1; }
       read -p "GR Number of the item: " GR
       LID=$(val "SELECT o.id FROM outbound_entries o JOIN parcels p ON p.id=o.parcel_id WHERE o.sale_id='$ID' AND p.gr_number='$(esc "$GR")';")
       [ -z "$LID" ] && { echo "GR '$GR' is not in $SC."; exit 1; }
       read -p "New quantity: " NV; num "$NV"
       # one transaction: adjust the parcel's stock by the difference, then the item (DB constraints block overselling)
       sql "UPDATE parcels SET quantity_sold = quantity_sold - (SELECT quantity_sold FROM outbound_entries WHERE id='$LID') + $NV WHERE id=(SELECT parcel_id FROM outbound_entries WHERE id='$LID'); UPDATE outbound_entries SET quantity_sold=$NV WHERE id='$LID';" ;;
    *) echo "Invalid choice."; exit 1 ;;
  esac
  sql "SELECT s.sale_code, s.buyer_ref, s.sold_date::date AS date, p.gr_number, trim_scale(o.quantity_sold) AS qty FROM sales s JOIN outbound_entries o ON o.sale_id=s.id JOIN parcels p ON p.id=o.parcel_id WHERE s.id='$ID' ORDER BY p.gr_number;"
else
  echo "Invalid choice."; exit 1
fi
