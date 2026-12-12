import 'package:design_system/design_system.dart';
import 'package:material_ui/material_ui.dart';

/// Unsplash stock standing in for merchant photography.
ImageProvider photo(String id, {int width = 420}) => NetworkImage(
  'https://images.unsplash.com/photo-$id?auto=format&fit=crop&w=$width&q=72',
);

/// Something a store sells.
class Item {
  const new({
    required this.id,
    required this.name,
    required this.detail,
    required this.priceCents,
    required this.photoId,
    this.tag,
  });

  final String id;
  final String name;
  final String detail;
  final int priceCents;
  final String photoId;
  final String? tag;
}

const List<Item> groceries = [
  Item(
    id: 'avocado',
    name: 'Hass avocados',
    detail: 'Each',
    priceCents: 175,
    photoId: '1523049673857-eb18f1d7b578',
  ),
  Item(
    id: 'strawberries',
    name: 'Strawberries',
    detail: r'1 lb · $4.99/lb',
    priceCents: 499,
    photoId: '1464965911861-746a04b4bca6',
  ),
  Item(
    id: 'bananas',
    name: 'Bananas',
    detail: r'Bunch · $0.59/lb',
    priceCents: 189,
    photoId: '1571771894821-ce9b6c11b08e',
  ),
  Item(
    id: 'oranges',
    name: 'Navel oranges',
    detail: '3 lb bag',
    priceCents: 549,
    photoId: '1547514701-42782101795e',
    tag: r'2 for $9',
  ),
  Item(
    id: 'broccoli',
    name: 'Broccoli crown',
    detail: 'Each · about 0.8 lb',
    priceCents: 229,
    photoId: '1459411621453-7b03977f4bfc',
  ),
  Item(
    id: 'lemons',
    name: 'Lemons',
    detail: 'Each',
    priceCents: 79,
    photoId: '1590502593747-42a996133562',
  ),
  Item(
    id: 'tomatoes',
    name: 'Vine tomatoes',
    detail: '1 lb',
    priceCents: 329,
    photoId: '1546094096-0df4bcaaa337',
  ),
  Item(
    id: 'vegbox',
    name: 'Mixed vegetables',
    detail: 'Box',
    priceCents: 1200,
    photoId: '1610832958506-aa56368176cf',
  ),
  Item(
    id: 'bread',
    name: 'Sourdough loaf',
    detail: '24 oz',
    priceCents: 650,
    photoId: '1509440159596-0249088772ff',
  ),
  Item(
    id: 'milk',
    name: 'Whole milk',
    detail: 'Half gallon',
    priceCents: 349,
    photoId: '1550583724-b2692b85b150',
  ),
  Item(
    id: 'eggs',
    name: 'Large eggs',
    detail: 'Dozen',
    priceCents: 429,
    photoId: '1582722872445-44dc5f7e3c8f',
  ),
];

const List<String> usualIds = ['avocado', 'strawberries', 'bananas'];
const List<String> freshIds = ['bread', 'milk', 'eggs'];
const List<String> aisleIds = [
  'avocado',
  'strawberries',
  'bananas',
  'oranges',
  'broccoli',
  'lemons',
  'tomatoes',
  'vegbox',
];
const String marketPhotoId = '1542838132-92c53300491e';

const List<Item> menu = [
  Item(
    id: 'ragu',
    name: 'Tagliatelle al ragù',
    detail: 'Slow-cooked beef, parmesan',
    priceCents: 1800,
    photoId: '1621996346565-e3dbc646d9a9',
  ),
  Item(
    id: 'bowl',
    name: 'Garden bowl',
    detail: 'Vegan · contains nuts',
    priceCents: 1150,
    photoId: '1540189549336-e6e99c3679fe',
  ),
  Item(
    id: 'pancakes',
    name: 'Ricotta pancakes',
    detail: 'Berries, maple',
    priceCents: 900,
    photoId: '1567620905732-2d1ec7ab7445',
  ),
];
const String restaurantPhotoId = '1473093295043-cdd812d0e601';

Map<String, Item> byId(List<Item> items) => {
  for (final item in items) item.id: item,
};

/// A cart for one store.
class Basket extends ChangeNotifier {
  new(this.items, [Map<String, int> initial = const {}])
    : _quantities = {...initial};

  final Map<String, Item> items;
  final Map<String, int> _quantities;

  int quantityOf(String id) => _quantities[id] ?? 0;

  int get count => _quantities.values.fold(0, (sum, n) => sum + n);

  int get totalCents => _quantities.entries.fold(
    0,
    (sum, line) => sum + items[line.key]!.priceCents * line.value,
  );

  /// "View cart · 3 items".
  String get label => 'View cart · $count ${count == 1 ? 'item' : 'items'}';

  void setQuantity(String id, int quantity) {
    if (quantity <= 0) {
      _quantities.remove(id);
    } else {
      _quantities[id] = quantity;
    }
    notifyListeners();
  }

  void add(String id) => setQuantity(id, quantityOf(id) + 1);

  void remove(String id) => setQuantity(id, quantityOf(id) - 1);
}

/// What the quantity buttons read out for [item].
QuantityLabels quantityLabels(Item item) => QuantityLabels(
  add: 'Add ${item.name} to cart',
  increase: 'Increase ${item.name} quantity',
  decrease: 'Decrease ${item.name} quantity',
);
