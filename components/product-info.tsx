"use client"

import { useEffect, useState, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { useCart } from "@/lib/cart-context"
import { Store, Truck, Package, MapPin, ShoppingBag, Heart, Video, ChevronDown } from "lucide-react"
import { useRouter } from "next/navigation"
import { Label } from "@/components/ui/label"
import { TranslatedText } from "./translated-text"
import type { ProductDetailResponse, ProductVariant } from "@/services/product-service"

interface ProductInfoProps {
  productData: ProductDetailResponse["data"]
  variants?: ProductVariant[]
  onVariantChange?: (variant: ProductVariant | null) => void
}

// Helper function to parse variant props_names
function parseVariantProps(propsNames: string): Record<string, string> {
  return propsNames.split(";").reduce((acc, prop) => {
    const [key, value] = prop.split(":")
    if (key && value) {
      acc[key.trim()] = value.trim()
    }
    return acc
  }, {} as Record<string, string>)
}

export function ProductInfo({ productData, variants = [], onVariantChange }: ProductInfoProps) {
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(
    variants.length > 0 ? variants[0] : null,
  )
  const [selectedPrimary, setSelectedPrimary] = useState<string | null>(null)
  const [selectedSecondary, setSelectedSecondary] = useState<string | null>(null)
  const [quantity, setQuantity] = useState(1)
  const { addToCart } = useCart()
  const router = useRouter()

  const priceInfo = productData.raw_data?.price_info
  const tieredPricing = productData.raw_data?.tiered_price_info
  const shopInfo = productData.raw_data?.shop_info
  const deliveryInfo = productData.raw_data?.delivery_info

  // Parse variants to extract variant properties dynamically
  const { primaryProperty, secondaryProperty, primaryValues, secondaryValues, primaryImageMap } = useMemo(() => {
    if (variants.length === 0) {
      return {
        primaryProperty: null,
        secondaryProperty: null,
        primaryValues: [],
        secondaryValues: [],
        primaryImageMap: new Map<string, string>(),
      }
    }

    // Get all property keys from the first variant to understand the structure
    const firstVariantProps = parseVariantProps(variants[0].props_names)
    const propertyKeys = Object.keys(firstVariantProps)

    // Determine primary and secondary properties
    // Primary is usually the first property (often Color)
    // Secondary is the second property (could be Size, Model, etc.)
    const primaryKey = propertyKeys[0] || null
    const secondaryKey = propertyKeys[1] || null

    const primarySet = new Set<string>()
    const secondarySet = new Set<string>()
    const primaryImageMap = new Map<string, string>()

    variants.forEach((variant) => {
      const props = parseVariantProps(variant.props_names)

      if (primaryKey) {
        const primaryValue = props[primaryKey] || ""
        if (primaryValue) {
          primarySet.add(primaryValue)
          // Store image for primary value (usually color)
          if (!primaryImageMap.has(primaryValue) && variant.variant_image) {
            primaryImageMap.set(primaryValue, variant.variant_image)
          }
        }
      }

      if (secondaryKey) {
        const secondaryValue = props[secondaryKey] || ""
        if (secondaryValue) {
          secondarySet.add(secondaryValue)
        }
      }
    })

    // Sort secondary values intelligently
    const sortedSecondary = Array.from(secondarySet).sort((a, b) => {
      // Try to sort sizes first
      const sizeOrder = ["S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "XXL", "XXXL", "XXXXL"]
      const aIndex = sizeOrder.indexOf(a)
      const bIndex = sizeOrder.indexOf(b)
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
      if (aIndex !== -1) return -1
      if (bIndex !== -1) return 1
      // For iPhone models, try to sort by number
      const aMatch = a.match(/(\d+)/)
      const bMatch = b.match(/(\d+)/)
      if (aMatch && bMatch) {
        const aNum = parseInt(aMatch[1])
        const bNum = parseInt(bMatch[1])
        if (aNum !== bNum) return aNum - bNum
      }
      return a.localeCompare(b)
    })

    return {
      primaryProperty: primaryKey,
      secondaryProperty: secondaryKey,
      primaryValues: Array.from(primarySet),
      secondaryValues: sortedSecondary,
      primaryImageMap,
    }
  }, [variants])

  // Initialize selected primary and secondary from first variant
  useEffect(() => {
    if (variants.length > 0 && !selectedPrimary && primaryProperty) {
      const firstVariant = variants[0]
      const props = parseVariantProps(firstVariant.props_names)

      setSelectedPrimary(props[primaryProperty] || primaryValues[0] || null)
      
      // Only set secondary if it exists
      if (secondaryProperty && !selectedSecondary) {
        setSelectedSecondary(props[secondaryProperty] || secondaryValues[0] || null)
      }
    }
  }, [variants, primaryProperty, secondaryProperty, primaryValues, secondaryValues, selectedPrimary, selectedSecondary])

  // Find variant based on selected primary and secondary
  useEffect(() => {
    if (selectedPrimary && primaryProperty) {
      let matchingVariant: ProductVariant | undefined

      if (selectedSecondary && secondaryProperty) {
        // Match both primary and secondary
        matchingVariant = variants.find((variant) => {
          const props = parseVariantProps(variant.props_names)
          return (
            props[primaryProperty] === selectedPrimary && props[secondaryProperty] === selectedSecondary
          )
        })
      } else {
        // Match only primary (when there's no secondary property)
        matchingVariant = variants.find((variant) => {
          const props = parseVariantProps(variant.props_names)
          return props[primaryProperty] === selectedPrimary
        })
      }

      if (matchingVariant) {
        setSelectedVariant(matchingVariant)
      }
    }
  }, [selectedPrimary, selectedSecondary, primaryProperty, secondaryProperty, variants])

  useEffect(() => {
    onVariantChange?.(selectedVariant)
  }, [selectedVariant, onVariantChange])

  const currentPrice = selectedVariant
    ? Number.parseFloat(selectedVariant.sale_price || selectedVariant.origin_price || "0")
    : Number.parseFloat(priceInfo?.price || productData.origin_price || "0")

  const minPrice = Number.parseFloat(priceInfo?.price_min || productData.origin_price_min || "0")
  const maxPrice = Number.parseFloat(priceInfo?.price_max || productData.origin_price_max || "0")

  const handleAddToCart = () => {
    const product = {
      id: String(productData.product_id),
      name: productData.title_en || productData.title_zh || "Product",
      price: currentPrice,
      image: selectedVariant?.variant_image || productData.images?.[0] || "",
      images: productData.images || [],
      category: { id: productData.category_id, name: "Category", slug: "category", subCategories: [] },
      description: productData.description_en || productData.description_zh || "",
      sizes: ["One Size"],
      colors: ["Default"],
      inStock: (selectedVariant?.stock || productData.total_stock) > 0,
      rating: 4.5,
      reviews: productData.sale_count,
      tags: [],
    }
    addToCart(product, "One Size", "Default", quantity)
    router.push("/cart")
  }

  const isOutOfStock = selectedVariant ? selectedVariant.stock <= 0 : productData.is_sold_out === 1
  const availableStock = selectedVariant ? selectedVariant.stock : productData.total_stock

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-serif font-bold mb-2">
          <TranslatedText text={productData.title_en || productData.title_zh || "Product"} as="span" />
        </h1>

        {productData.raw_data?.title && productData.title_en !== productData.raw_data.title && (
          <p className="text-sm text-muted-foreground mb-4">
            <TranslatedText text={productData.raw_data.title} />
          </p>
        )}

        <div className="flex items-baseline gap-3 mb-4">
          <span className="text-3xl font-bold text-primary">
            {productData.currency} {currentPrice.toFixed(2)}
          </span>
          {selectedVariant?.previous_origin_price && (
            <span className="text-xl text-muted-foreground line-through">
              {productData.currency} {Number.parseFloat(selectedVariant.previous_origin_price).toFixed(2)}
            </span>
          )}
          {!selectedVariant && maxPrice > minPrice && (
            <span className="text-lg text-muted-foreground">
              - {productData.currency} {maxPrice.toFixed(2)}
            </span>
          )}
        </div>

        {tieredPricing && tieredPricing.prices && tieredPricing.prices.length > 0 && (
          <div className="bg-muted/50 rounded-lg p-4 mb-4">
            <h3 className="font-semibold mb-2 text-sm">Bulk Pricing</h3>
            <div className="space-y-1">
              {tieredPricing.prices.map((tier, idx) => (
                <div key={idx} className="text-sm flex justify-between">
                  <span>
                    {tier.beginAmount}+ {productData.offer_unit}
                  </span>
                  <span className="font-semibold">
                    {productData.currency} {tier.price}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3 mb-4">
          <div className="flex items-center gap-2 text-sm">
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
            <span>{(selectedVariant?.sale_count || productData.sale_count).toLocaleString()} sold</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Package className="h-4 w-4 text-muted-foreground" />
            <span>
              Min. order: {tieredPricing?.begin_num || 1} {productData.offer_unit}
            </span>
          </div>
          {availableStock > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-green-600 font-medium">{availableStock.toLocaleString()} in stock</span>
            </div>
          )}
          {isOutOfStock && <span className="text-destructive font-medium text-sm">Sold Out</span>}
        </div>

        {productData.original_currency && productData.exchange_rate && (
          <p className="text-xs text-muted-foreground">
            Converted from {productData.original_currency} using rate{" "}
            {productData.exchange_rate.rate} ({productData.exchange_rate.updated_at}).
          </p>
        )}
      </div>

      {productData.description_en || productData.description_zh ? (
        <div className="border-t pt-6">
          <p className="text-muted-foreground leading-relaxed">
            <TranslatedText text={productData.description_en || productData.description_zh || ""} />
          </p>
        </div>
      ) : null}

      {productData.product_props && productData.product_props.length > 0 && (
        <div className="border-t pt-6">
          <h3 className="font-semibold mb-3">Product Specifications</h3>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {productData.product_props.map((prop, idx) => {
              const [key, value] = Object.entries(prop)[0]
              return (
                <div key={idx} className="flex gap-2">
                  <span className="text-muted-foreground">{key}:</span>
                  <span className="font-medium">{value}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {variants.length > 0 && primaryProperty && (
        <div className="space-y-4 border-t pt-6">
          {/* Primary Property Selection (usually Color) */}
          {primaryValues.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <Label className="text-base font-semibold">
                  {primaryProperty}: {selectedPrimary || `Select ${primaryProperty}`}
                </Label>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="flex gap-2 flex-wrap">
                {primaryValues.map((value) => {
                  const valueImage = primaryImageMap.get(value)
                  const isSelected = selectedPrimary === value
                  return (
                    <button
                      key={value}
                      onClick={() => {
                        setSelectedPrimary(value)
                        // If current secondary doesn't exist for this primary, select first available secondary
                        if (secondaryProperty) {
                          const primaryVariants = variants.filter((v) => {
                            const props = parseVariantProps(v.props_names)
                            return props[primaryProperty] === value
                          })
                          const availableSecondary = primaryVariants.map((v) => {
                            const props = parseVariantProps(v.props_names)
                            return props[secondaryProperty]
                          })
                          if (selectedSecondary && !availableSecondary.includes(selectedSecondary)) {
                            setSelectedSecondary(availableSecondary[0] || null)
                          }
                        }
                      }}
                      className={`relative w-16 h-16 rounded-lg border-2 overflow-hidden transition-all ${
                        isSelected
                          ? "border-primary ring-2 ring-primary ring-offset-2"
                          : "border-gray-300 hover:border-primary"
                      }`}
                    >
                      {valueImage ? (
                        <img
                          src={valueImage}
                          alt={value}
                          className="w-full h-full object-cover"
                          crossOrigin="anonymous"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full bg-muted flex items-center justify-center text-xs text-center px-1">
                          {value}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Secondary Property Selection (could be Size, Model, etc.) */}
          {secondaryValues.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <Label className="text-base font-semibold">
                  {secondaryProperty}: {selectedSecondary || `Select ${secondaryProperty}`}
                </Label>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="flex gap-2 flex-wrap max-h-48 overflow-y-auto">
                {secondaryValues.map((value) => {
                  // Check if this secondary value is available for selected primary
                  const isAvailable = selectedPrimary && secondaryProperty
                    ? variants.some((v) => {
                        const props = parseVariantProps(v.props_names)
                        return (
                          props[primaryProperty] === selectedPrimary &&
                          props[secondaryProperty] === value &&
                          v.stock > 0
                        )
                      })
                    : secondaryProperty
                      ? variants.some((v) => {
                          const props = parseVariantProps(v.props_names)
                          return props[secondaryProperty] === value && v.stock > 0
                        })
                      : true

                  const isSelected = selectedSecondary === value
                  return (
                    <button
                      key={value}
                      onClick={() => setSelectedSecondary(value)}
                      disabled={!isAvailable}
                      className={`px-4 py-2 rounded-full border-2 text-sm font-medium transition-all whitespace-nowrap ${
                        isSelected
                          ? "border-primary bg-primary text-primary-foreground"
                          : isAvailable
                            ? "border-gray-300 hover:border-primary hover:bg-primary/5"
                            : "border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed"
                      }`}
                    >
                      {value}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="border-t pt-6">
        <Label className="text-base font-semibold mb-3 block">Quantity</Label>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setQuantity(Math.max(tieredPricing?.begin_num || 1, quantity - 1))}
          >
            -
          </Button>
          <span className="text-lg font-medium w-16 text-center">{quantity}</span>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setQuantity(Math.min(availableStock, quantity + 1))}
            disabled={quantity >= availableStock}
          >
            +
          </Button>
          <span className="text-sm text-muted-foreground ml-2">{productData.offer_unit}</span>
        </div>
      </div>

      <div className="flex gap-3 pt-4">
        <Button size="lg" className="flex-1" onClick={handleAddToCart} disabled={isOutOfStock}>
          {isOutOfStock ? "Out of Stock" : "Add to Cart"}
        </Button>
        <Button size="lg" variant="outline">
          <Heart className="h-5 w-5" />
        </Button>
      </div>

      {shopInfo && (
        <div className="border-t pt-6">
          <h3 className="font-semibold mb-3 flex items-center gap-2">
            <Store className="h-5 w-5" />
            Seller Information
          </h3>
          <div className="space-y-2 text-sm">
            <div>
              <span className="text-muted-foreground">Shop:</span>{" "}
              <a
                href={shopInfo.shop_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                {shopInfo.shop_name}
              </a>
            </div>
            <div>
              <span className="text-muted-foreground">Seller ID:</span> {shopInfo.seller_login_id}
            </div>
          </div>
        </div>
      )}

      {deliveryInfo && (
        <div className="border-t pt-6 space-y-3">
          <div className="flex items-center gap-3 text-sm">
            <MapPin className="h-5 w-5 text-muted-foreground" />
            <span>Ships from: {deliveryInfo.location}</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Truck className="h-5 w-5 text-muted-foreground" />
            <span>
              Delivery fee: {productData.currency} {deliveryInfo.delivery_fee}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Package className="h-5 w-5 text-muted-foreground" />
            <span>Unit weight: {deliveryInfo.unit_weight} kg</span>
          </div>
        </div>
      )}

      {productData.video_url && (
        <div className="border-t pt-6">
          <a
            href={productData.video_url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-primary hover:underline"
          >
            <Video className="h-5 w-5" />
            Watch Product Video
          </a>
        </div>
      )}
    </div>
  )
}
